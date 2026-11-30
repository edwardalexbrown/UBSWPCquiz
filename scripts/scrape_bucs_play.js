// Pulls every Bristol men's and women's 1st/2nd team page, fixture list, match team sheet and
// per-team season stats table from BUCS Play, then downloads it all as one JSON file
// (bucs_play_bristol_waterpolo_all.json). Move that file to data/ and run scripts/build_data.py.
//
// Run it in Chrome on any bucs.playwaze.com page while logged in (DevTools console).
// Takes 6-8 minutes; progress is in window.__wp.log, and window.__wp.status becomes 'done'.
// For a new season: find the community via Community-GetSeasonView?NetworkCode=<code> and the
// team IDs via home-getapageofteamsforuserforcommunity?CommunityId=<id>, then add a line to S.
// 20-21 has no teams (COVID), so it's left out.

window.__wp.log.
// For a new season: find the community via Community-GetSeasonView?NetworkCode=<code> and the
// team IDs via home-getapageofteamsforuserforcommunity?CommunityId=<id>, then add a line to S.
// 20-21 has no teams (COVID), so it's left out.

window.__wp = {status: 'running', log: [], errors: [], out: null};
(async () => {
  const W = window.__wp;
  try {
    // Men's 1st/2nd ("1st", "2nd") and women's 1st/2nd ("w1st", "w2nd") for every season on BUCS Play.
    // 19-20 has no women's teams listed; 21-22 also had a Women's 3 (teams/58440-C), left out.
    const S = {
      "19-20": {root: "/bucs-water-polo-19-20/dq3rgjnef6/", teams: {"1st": "Teams/22ti8w3mdq78ti", "2nd": "Teams/ueengo6t4a1tbg"}},
      "21-22": {root: "/water-polo-21-22/psn29u4e3hia/", teams: {"1st": "teams/58436-C", "2nd": "teams/58437-C", "w1st": "teams/58438-C", "w2nd": "teams/58439-C"}},
      "22-23": {root: "/water-polo-22-23/7dtjzvclmtr/", teams: {"1st": "teams/237638-A", "2nd": "teams/237639-A", "w1st": "teams/237640-A", "w2nd": "teams/237641-A"}},
      "23-24": {root: "/bucs-water-polo-23-24/su3vhya7nr5wi3/", teams: {"1st": "teams/375931-C", "2nd": "teams/375932-C", "w1st": "teams/375933-C", "w2nd": "teams/375934-C"}},
      "24-25": {root: "/bucs-water-polo-24-25/s7xcyf1jddij/", teams: {"1st": "teams/612634-B", "2nd": "teams/612635-B", "w1st": "teams/612632-B", "w2nd": "teams/612633-B"}},
      "25-26": {root: "/bucs-water-polo-25-26/fls72vzr9g/", teams: {"1st": "teams/668517-B", "2nd": "teams/668518-B", "w1st": "teams/668519-B", "w2nd": "teams/668520-B"}},
      "26-27": {root: "/bucs-water-polo-26-27/lmg2naem8a/", teams: {"1st": "teams/718119-B", "2nd": "teams/718120-B", "w1st": "teams/718079-B", "w2nd": "teams/718080-B"}}
    };
    const STATS = ['goals_Individual', 'exclusions_Individual', 'assists_Individual', 'penalties_Individual',
      'yellow_cards_Individual', 'red_cards_Individual', 'player_of_the_match_Individual', 'Appearances'];
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    async function req(url, opts) {
      for (let a = 0; a < 3; a++) {
        try {
          const r = await fetch(url, Object.assign({credentials: 'include'}, opts || {}));
          if (r.ok) return await r.text();
          W.errors.push(['status', r.status, url.slice(0, 160)]);
        } catch (e) { W.errors.push(['exc', String(e), url.slice(0, 160)]); }
        await sleep(1000 * (a + 1));
      }
      return null;
    }
    const parse = h => new DOMParser().parseFromString(h, 'text/html');
    const clean = h => {
      const d = parse(h);
      d.querySelectorAll('script,style,svg,noscript,link,meta,iframe').forEach(e => e.remove());
      d.querySelectorAll('img').forEach(e => { e.removeAttribute('src'); e.removeAttribute('srcset'); });
      return (d.body ? d.body.innerHTML : '').replace(/\n\s*\n+/g, '\n').replace(/[ \t]{2,}/g, ' ');
    };
    const T = e => e ? e.textContent.replace(/\s+/g, ' ').trim() : '';
    const DA = e => Object.assign({}, e && e.dataset ? e.dataset : {});
    function parseStats(arr) {
      const o = {};
      arr.forEach(s => {
        const m = s.match(/^(\d+)\s*x\s*(.+)$/i);
        if (m) { const k = m[2].trim(); o[k] = (o[k] || 0) + parseInt(m[1], 10); }
        else { o._raw = (o._raw || []).concat([s]); }  // e.g. "Player of the Match"
      });
      return o;
    }
    function parseSheetRows(container) {
      return Array.from(container.querySelectorAll('.fixture-player')).map(r => {
        const statsRaw = Array.from(r.querySelectorAll('.people-stats > *')).map(T).filter(Boolean);
        const ids = {};
        [r, ...r.querySelectorAll('*')].forEach(e => { for (const [k, v] of Object.entries(DA(e))) { if (!ids[k]) ids[k] = v; } });
        return {name: T(r.querySelector('.people-name')), subs: Array.from(r.querySelectorAll('.people-sub')).map(T).filter(Boolean),
          statsRaw, stats: parseStats(statsRaw), ids};
      });
    }
    const cardText = (d, title) => {
      const h = Array.from(d.querySelectorAll('*')).find(e => e.children.length === 0 && T(e) === title);
      if (!h) return null;
      let e = h;
      for (let k = 0; k < 4 && e.parentElement; k++) { e = e.parentElement; if (/card/i.test(e.className)) break; }
      return T(e);
    };
    const out = {source: 'BUCS Play (bucs.playwaze.com)', scrapedAt: new Date().toISOString(), seasons: {},
      raw: {teamPages: {}, fixtureLists: {}, fixturePages: {}, statTables: {}}};
    W.out = out;
    for (const [season, cfg] of Object.entries(S)) {
      const root = cfg.root, cid = root.split('/')[2];
      out.seasons[season] = {root, communityId: cid, teams: {}};
      for (const [label, teamId] of Object.entries(cfg.teams)) {
        const key = season + ' ' + label;
        W.log.push('team ' + key);
        const team = {teamId, label};
        out.seasons[season].teams[label] = team;

        const tp = await req(root + 'Team-GetSingleTeamData?TeamId=' + encodeURIComponent(teamId));
        if (tp) {
          const d = parse(tp);
          team.name = Array.from(d.querySelectorAll('*')).filter(e => e.children.length === 0 && /Bristol/i.test(T(e))).map(T)[0] || null;
          team.captains = Array.from(d.querySelectorAll('.captains-list .people-row')).map(r => ({
            name: T(r.querySelector('.people-name-details') || r.querySelector('.people-name')), userId: r.dataset.userid || null}));
          const sqHdr = Array.from(d.querySelectorAll('.card-title')).find(e => /^Squad/i.test(T(e)));
          const sqCard = sqHdr ? sqHdr.closest('.community-page-card') : null;
          team.squad = sqCard ? Array.from(sqCard.querySelectorAll('.people-row')).map(r => ({
            name: T(r.querySelector('.people-name-details') || r.querySelector('.people-name')), userId: r.dataset.userid || null})) : [];
          out.raw.teamPages[key] = clean(tp);
        }

        const fl = await req(root + 'fixture-fixturelistpage?teamId=' + encodeURIComponent(teamId));
        team.fixtures = [];
        if (fl) {
          const d = parse(fl);
          team.fixtureListLoaders = d.querySelectorAll('.loading, .load-more, .pagination').length;
          d.querySelectorAll('tr.fixture-table-row').forEach(tr => {
            const ds = DA(tr);
            team.fixtures.push({fixtureId: ds.id, home: ds.home, away: ds.away, competition: ds.competitionname,
              date: ds.date, time: ds.time, listText: T(tr), data: ds});
          });
          out.raw.fixtureLists[key] = clean(fl);
        }

        for (const f of team.fixtures) {
          const fp = await req(root + 'fixture-display?fixtureId=' + encodeURIComponent(f.fixtureId));
          if (!fp) { f.error = 'fetch failed'; continue; }
          const d = parse(fp);
          f.resultBreakdown = cardText(d, 'Result breakdown');
          f.fixtureDetails = cardText(d, 'Fixture details');
          const sheets = [];
          for (const c of d.querySelectorAll('.teamPlayers-container')) {
            const side = c.dataset.teamPanel, pid = c.dataset.participantid;
            let players = parseSheetRows(c);
            const hasLoader = !!c.querySelector('.loading');
            if (hasLoader) {  // long sheets lazy-load; ask for the whole sheet in one page
              const j = await req(root + 'Fixture-SearchTeamSheetPlayers?fixtureId=' + encodeURIComponent(f.fixtureId) +
                '&participantId=' + encodeURIComponent(pid) + '&search=&page=1&pageSize=200');
              try {
                const jj = JSON.parse(j);
                const more = parseSheetRows(parse('<div>' + (jj.ExtraData || '') + '</div>').body);
                f.sheetEndpoint = (f.sheetEndpoint || []).concat([[side, players.length, more.length, jj.ExtraObj]]);
                if (more.length > players.length) players = more;
              } catch (e) { f.sheetEndpointError = String(e); }
            }
            sheets.push({side, participantId: pid, hasLoader, players});
          }
          f.sheets = sheets;
          out.raw.fixturePages[key + ' ' + f.fixtureId] = clean(fp);
          W.log.push('fx ' + key + ' ' + f.date + ' ' + sheets.map(s => s.side + ':' + s.players.length).join(','));
        }

        team.statTables = {};
        for (const sid of STATS) {
          const rows = [], seen = new Set(), rawPages = [];
          let lastScore = 0, lastPos = 0;
          for (let page = 1; page <= 6; page++) {
            const body = new URLSearchParams({StatisticId: sid, CompetitionId: '', CommunityId: 'CommunityDocuments/' + cid,
              TeamId: teamId, TeamTypeId: '', teamCategoryId: '', MemberId: '', lastScore: String(lastScore),
              lastPosition: String(lastPos), page: String(page)});
            const h = await req(root + 'statistic-getcommunitystatisticshtml', {method: 'POST', body,
              headers: {'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8', 'X-Requested-With': 'XMLHttpRequest'}});
            if (!h) break;
            rawPages.push(clean('<table>' + h + '</table>'));
            const dd = parse('<table>' + h + '</table>');
            let added = 0;
            for (const tr of Array.from(dd.querySelectorAll('tr')).filter(tr => tr.querySelectorAll('td').length >= 3)) {
              const cells = Array.from(tr.querySelectorAll('td')).map(T);
              const ids = {};
              [tr, ...tr.querySelectorAll('*')].forEach(e => { for (const [k, v] of Object.entries(DA(e))) { if (!ids[k]) ids[k] = v; } });
              const k = cells.join('|');
              if (seen.has(k)) continue;
              seen.add(k); added++;
              rows.push({cells, name: T(tr.querySelector('.people-name, .player-name, [class*=name]')) || null, ids});
              lastScore = cells[cells.length - 1]; lastPos = cells[0];
            }
            if (added === 0) break;
          }
          team.statTables[sid] = rows;
          out.raw.statTables[key + ' ' + sid] = rawPages;
        }
        W.log.push('done ' + key + ' fixtures=' + team.fixtures.length + ' squad=' + (team.squad || []).length);
      }
    }
    const blob = new Blob([JSON.stringify(out)], {type: 'application/json'});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'bucs_play_bristol_waterpolo_all.json';
    document.body.appendChild(a); a.click(); a.remove();
    W.status = 'done';
  } catch (e) { W.status = 'error'; W.errors.push(['fatal', String(e && e.stack || e)]); }
})();
