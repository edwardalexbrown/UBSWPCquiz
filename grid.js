// ============================================================================
// THE GRID — 3x3 CLUB GEOGRID (Daily + Practice Mode)
// 3 Row Categories x 3 Column Categories = 9 Squares
// Refreshes once per day (deterministic seed per date + scope), with optional
// Practice Grid unlocked once today's daily grid is finished.
// ============================================================================

let geoGridState = {
  genderFilter: 'Open', // 'Open' | 'Female' | 'All'
  isPractice: false,
  dateStr: '',
  profiles: [],
  rows: [],
  cols: [],
  validMap: [],
  cells: [],
  usedPlayers: new Set(),
  guessesLeft: 10,
  maxGuesses: 10,
  done: false,
  won: false,
  activeCell: null,
  feedback: ''
};

const WELSH_OPPONENTS = ['cardiff', 'cardiff met', 'swansea', 'aberystwyth'];

function getGridTodayDateStr() {
  if (typeof getDailyDateString === 'function') return getDailyDateString();
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatGridDateShort(dateStr) {
  const parts = String(dateStr || '').split('-');
  if (parts.length !== 3) return dateStr;
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const mIdx = parseInt(parts[1], 10) - 1;
  return `${parseInt(parts[2], 10)} ${months[mIdx] || parts[1]}`;
}

function makeGridRng(seedStr) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let a = h >>> 0;
  return function () {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function getGridDailyStorageKey(dateStr, genderFilter) {
  return `ubswpc_grid_daily_v2_${dateStr}_${genderFilter}`;
}

function loadDailyGridProgress(dateStr, genderFilter) {
  try {
    const raw = localStorage.getItem(getGridDailyStorageKey(dateStr, genderFilter));
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

function saveDailyGridProgress() {
  if (geoGridState.isPractice || !geoGridState.dateStr) return;
  try {
    const payload = {
      cells: geoGridState.cells,
      usedPlayers: [...geoGridState.usedPlayers],
      guessesLeft: geoGridState.guessesLeft,
      done: geoGridState.done,
      won: geoGridState.won,
      feedback: geoGridState.feedback
    };
    localStorage.setItem(
      getGridDailyStorageKey(geoGridState.dateStr, geoGridState.genderFilter),
      JSON.stringify(payload)
    );
  } catch (e) {}
}

function getTodayGridAttemptSummary(dailyCat) {
  const gender = dailyCat === 'mens' ? 'Open' : (dailyCat === 'womens' ? 'Female' : 'All');
  const saved = loadDailyGridProgress(getGridTodayDateStr(), gender);
  if (!saved) return { played: false, done: false, label: '—' };
  const count = Array.isArray(saved.usedPlayers) ? saved.usedPlayers.length : 0;
  const usedAny = typeof saved.guessesLeft === 'number' ? saved.guessesLeft < 10 : (saved.mistakesMade > 0);
  return {
    played: count > 0 || usedAny || saved.done,
    done: !!saved.done,
    label: saved.done ? `${count}/9` : (count > 0 ? `${count}/9…` : '—')
  };
}

function normalizeGridOpp(opp) {
  if (!opp) return '';
  return opp
    .replace(/\s+(Men's|Women's|Open|Female)\s*\d*\s*$/i, '')
    .replace(/\s+\d+$/, '')
    .trim();
}

function getSurname(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/);
  return parts.length > 1 ? parts[parts.length - 1] : parts[0] || '';
}

function getFirstName(fullName) {
  const parts = String(fullName || '').trim().split(/\s+/);
  return parts[0] || '';
}

function buildGeoGridProfiles(genderFilter) {
  const map = new Map();

  if (typeof SEASONS_DATA !== 'undefined') {
    const seasonKeys = Object.keys(SEASONS_DATA).sort();
    seasonKeys.forEach(sKey => {
      const sObj = SEASONS_DATA[sKey];
      if (!sObj) return;
      const isNonBucs = Boolean(sObj.nonBucs);
      const seasonLabel = sObj.season || sKey;
      (sObj.players || []).forEach(p => {
        if (genderFilter !== 'All' && p.gender !== genderFilter) return;
        let rec = map.get(p.name);
        if (!rec) {
          rec = {
            name: p.name,
            gender: p.gender,
            apps: 0,
            goals: 0,
            goalApps: 0,
            wins: 0,
            draws: 0,
            losses: 0,
            eusaApps: 0,
            eusaGoals: 0,
            seasons: new Set(),
            scoringSeasons: new Set(),
            debutSeason: null,
            lastSeason: null,
            maxSeasonApps: 0,
            maxSeasonGoals: 0,
            maxSeasonWins: 0,
            squads: new Set(),
            bestGameGoals: 0,
            hatTricks: 0,
            fiveGoalGames: 0,
            playedVs: new Set(),
            scoredVs: new Set(),
            beatVs: new Set(),
            scoredVsWelsh: false,
            beatWelsh: false,
            playedCup: false,
            scoredCup: false,
            wasMatchTopScorer: false,
            scoredAway: false,
            teammates: new Set()
          };
          map.set(p.name, rec);
        }
        const pApps = p.appearances || 0;
        const pGoals = p.goals || 0;
        if (isNonBucs) {
          rec.eusaApps += pApps;
          rec.eusaGoals += pGoals;
          return;
        }
        const pWins = p.wins || 0;
        rec.apps += pApps;
        rec.goals += pGoals;
        rec.goalApps += p.goalApps || 0;
        rec.wins += pWins;
        rec.draws += p.draws || 0;
        rec.losses += p.losses || 0;

        if (pApps > 0) {
          rec.seasons.add(seasonLabel);
          if (!rec.debutSeason || seasonLabel < rec.debutSeason) rec.debutSeason = seasonLabel;
          if (!rec.lastSeason || seasonLabel > rec.lastSeason) rec.lastSeason = seasonLabel;
        }
        if (pGoals > 0) rec.scoringSeasons.add(seasonLabel);
        if (pApps > rec.maxSeasonApps) rec.maxSeasonApps = pApps;
        if (pGoals > rec.maxSeasonGoals) rec.maxSeasonGoals = pGoals;
        if (pWins > rec.maxSeasonWins) rec.maxSeasonWins = pWins;

        const sqApps = p.squadAppearances || {};
        ['Open 1', 'Open 2', 'Female 1', 'Female 2'].forEach(sq => {
          if ((sqApps[sq] || 0) > 0) rec.squads.add(sq);
        });
      });
    });
  }

  if (typeof MATCH_STATS !== 'undefined' && Array.isArray(MATCH_STATS.matches)) {
    MATCH_STATS.matches.forEach(m => {
      if (m.nonBucs) return;
      const oppShort = normalizeGridOpp(m.opponent);
      const oppLower = oppShort.toLowerCase();
      const isWelsh = WELSH_OPPONENTS.some(w => oppLower === w || oppLower.startsWith(w));
      const comp = String(m.competition || '');
      const isCup = /National Championship|National Trophy/i.test(comp);
      const isWin = m.result === 'W';
      const isAway = m.isHome === false;
      const roster = m.roster || [];
      const rosterNames = roster.map(r => r.name);

      let maxG = 0;
      if (m.rosterHasGoals) {
        roster.forEach(r => { if ((r.goals || 0) > maxG) maxG = r.goals || 0; });
      }

      roster.forEach(r => {
        const rec = map.get(r.name);
        if (!rec) return;
        if (oppShort) {
          rec.playedVs.add(oppShort);
          if (isWin) {
            rec.beatVs.add(oppShort);
            if (isWelsh) rec.beatWelsh = true;
          }
        }
        if (isCup) rec.playedCup = true;

        const g = r.goals || 0;
        if (m.rosterHasGoals || g > 0) {
          if (g > rec.bestGameGoals) rec.bestGameGoals = g;
          if (g >= 3) rec.hatTricks++;
          if (g >= 5) rec.fiveGoalGames++;
          if (g > 0 && oppShort) rec.scoredVs.add(oppShort);
          if (g > 0 && isWelsh) rec.scoredVsWelsh = true;
          if (g > 0 && isCup) rec.scoredCup = true;
          if (g > 0 && isAway) rec.scoredAway = true;
          if (maxG > 0 && g === maxG) rec.wasMatchTopScorer = true;
        }

        rosterNames.forEach(other => {
          if (other !== r.name) rec.teammates.add(other);
        });
      });
    });
  }

  const list = [...map.values()].map(p => {
    p.gpg = p.goalApps >= 5 ? p.goals / p.goalApps : null;
    p.winPct = p.apps >= 5 ? (p.wins / p.apps) * 100 : null;
    return p;
  });

  list.sort((a, b) => b.apps - a.apps || b.goals - a.goals || a.name.localeCompare(b.name));
  return list;
}

function buildGeoGridCategories(profiles, genderFilter) {
  const cats = [];
  const addCat = (id, family, label, sub, pred, isInitials = false) => {
    const members = new Set();
    profiles.forEach(p => { if (pred(p)) members.add(p.name); });
    if (members.size >= 4) {
      cats.push({ id, family, label, sub, isInitials, members });
    }
  };

  // 1, 2 & 15. Squad played for / Both / One-squad loyalist
  if (genderFilter === 'Open') {
    addCat('sq_o1', 'squad', 'Open 1s', 'Played for Open 1s', p => p.squads.has('Open 1'));
    addCat('sq_o2', 'squad', 'Open 2s', 'Played for Open 2s', p => p.squads.has('Open 2'));
    addCat('sq_o1_only', 'squad', 'Open 1s Only', 'Never played Open 2s', p => p.squads.has('Open 1') && !p.squads.has('Open 2'));
    addCat('sq_o2_only', 'squad', 'Open 2s Only', 'Never played Open 1s', p => p.squads.has('Open 2') && !p.squads.has('Open 1'));
    addCat('sq_both_o', 'squad', 'Both 1s & 2s', 'Played for Open 1s & 2s', p => p.squads.has('Open 1') && p.squads.has('Open 2'));
  } else if (genderFilter === 'Female') {
    addCat('sq_f1', 'squad', "Women's 1s", "Played for Women's 1s", p => p.squads.has('Female 1'));
    addCat('sq_f2', 'squad', "Women's 2s", "Played for Women's 2s", p => p.squads.has('Female 2'));
    addCat('sq_f1_only', 'squad', "Women's 1s Only", "Never played Women's 2s", p => p.squads.has('Female 1') && !p.squads.has('Female 2'));
    addCat('sq_f2_only', 'squad', "Women's 2s Only", "Never played Women's 1s", p => p.squads.has('Female 2') && !p.squads.has('Female 1'));
    addCat('sq_both_f', 'squad', 'Both 1s & 2s', "Played for Women's 1s & 2s", p => p.squads.has('Female 1') && p.squads.has('Female 2'));
  } else {
    addCat('sq_o1', 'squad', 'Open 1s', 'Played for Open 1s', p => p.squads.has('Open 1'));
    addCat('sq_o2', 'squad', 'Open 2s', 'Played for Open 2s', p => p.squads.has('Open 2'));
    addCat('sq_f1', 'squad', "Women's 1s", "Played for Women's 1s", p => p.squads.has('Female 1'));
    addCat('sq_f2', 'squad', "Women's 2s", "Played for Women's 2s", p => p.squads.has('Female 2'));
    addCat('sq_both_all', 'squad', 'Both 1s & 2s', 'Played for both 1s & 2s', p => p.squads.size >= 2);
  }

  // 3. Played in a specific season
  ['2021/22', '2022/23', '2023/24', '2024/25', '2025/26', '2026/27'].forEach(s => {
    addCat(`season_${s}`, 'season', `Played ${s}`, `Appeared in ${s}`, p => p.seasons.has(s));
  });

  // 4. Debut season
  ['2022/23', '2023/24', '2024/25', '2025/26'].forEach(s => {
    addCat(`debut_${s}`, 'debut', `Debut ${s}`, `First BUCS season ${s}`, p => p.debutSeason === s);
  });

  // 5. Number of seasons played
  addCat('seasons_3plus', 'longevity', '3+ Seasons', 'Played 3+ BUCS seasons', p => p.seasons.size >= 3);
  addCat('seasons_1only', 'longevity', '1 Season Only', 'Played in exactly 1 season', p => p.seasons.size === 1);

  // 6. Career appearances
  addCat('apps_10', 'apps', '10+ Apps', '10+ career BUCS games', p => p.apps >= 10);
  addCat('apps_20', 'apps', '20+ Apps', '20+ career BUCS games', p => p.apps >= 20);

  // 7 & 11 (extra). Career goals
  addCat('goals_10', 'goals', '10+ Goals', '10+ career BUCS goals', p => p.goals >= 10);
  addCat('goals_25', 'goals', '25+ Goals', '25+ career BUCS goals', p => p.goals >= 25);
  addCat('goals_under_10', 'goals', 'Less than 10 Goals', 'Under 10 recorded BUCS goals (1+ scorer games)', p => p.goalApps >= 1 && p.goals < 10);
  addCat('goals_0', 'goals', '0 BUCS Goals', '5+ scorer-recorded games, 0 goals', p => p.goalApps >= 5 && p.goals === 0);

  // 8. Single-season goals
  addCat('sgoals_10', 'season_goals', '10+ in a Season', '10+ goals in one season', p => p.maxSeasonGoals >= 10);

  // 9. Single-match scoring feat
  addCat('feat_hattrick', 'feat', 'Hat-Trick (3+)', '3+ goals in one match', p => p.hatTricks >= 1);
  addCat('feat_5goal', 'feat', '5+ in a Game', '5+ goals in one match', p => p.fiveGoalGames >= 1);

  // 10. Goals per game
  addCat('gpg_1', 'gpg', '1.0+ Goals/Game', '1.0+ GPG (5+ goal apps)', p => p.gpg !== null && p.gpg >= 1.0);
  addCat('gpg_2', 'gpg', '2.0+ Goals/Game', '2.0+ GPG (5+ goal apps)', p => p.gpg !== null && p.gpg >= 2.0);

  // 11. Career wins / Win %
  addCat('wins_10', 'wins', '10+ BUCS Wins', '10+ career wins', p => p.wins >= 10);
  addCat('winpct_70', 'wins', '70%+ Win Rate', '70%+ win rate (5+ apps)', p => p.winPct !== null && p.winPct >= 70);

  // 12, 13, 16. Played vs / Scored vs / Beat specific opponents
  const oppPlayedCounts = new Map();
  const oppScoredCounts = new Map();
  const oppBeatCounts = new Map();
  profiles.forEach(p => {
    p.playedVs.forEach(o => oppPlayedCounts.set(o, (oppPlayedCounts.get(o) || 0) + 1));
    p.scoredVs.forEach(o => oppScoredCounts.set(o, (oppScoredCounts.get(o) || 0) + 1));
    p.beatVs.forEach(o => oppBeatCounts.set(o, (oppBeatCounts.get(o) || 0) + 1));
  });

  [...oppPlayedCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 8).forEach(([opp, cnt]) => {
    if (cnt >= 10) addCat(`played_vs_${opp}`, 'opp_played', `Appeared against ${opp}`, `Appeared against ${opp}`, p => p.playedVs.has(opp));
  });
  [...oppScoredCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 7).forEach(([opp, cnt]) => {
    if (cnt >= 6) addCat(`scored_vs_${opp}`, 'opp_scored', `Scored vs ${opp}`, `Scored against ${opp}`, p => p.scoredVs.has(opp));
  });
  [...oppBeatCounts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 7).forEach(([opp, cnt]) => {
    if (cnt >= 10) addCat(`beat_${opp}`, 'opp_beat', `Beat ${opp}`, `Won a match vs ${opp}`, p => p.beatVs.has(opp));
  });

  // 14. Teammate / Never played with a club stalwart
  profiles.slice(0, 8).forEach(star => {
    if (star.apps >= 15) {
      addCat(`tm_${star.name}`, 'teammate', `Played w/ ${star.name}`, `Teammate of ${star.name}`, p => p.teammates.has(star.name));
      addCat(`no_tm_${star.name}`, 'teammate', `Never Played w/ ${star.name}`, `Never played a match with ${star.name}`, p => p.name !== star.name && !p.teammates.has(star.name));
    }
  });

  // 17 & extra #9. Welsh uni stats
  addCat('welsh_scorer', 'welsh', 'Scored vs Welsh Uni', 'Cardiff, Met, Swansea, Aber', p => p.scoredVsWelsh);
  addCat('welsh_beat', 'welsh', 'Beat a Welsh Uni', 'Won vs Cardiff, Met, Swansea or Aber', p => p.beatWelsh);

  // 18 & extra #1. BUCS Cup match
  addCat('cup_player', 'cup', 'BUCS Cup Match', 'Nat. Championship / Trophy', p => p.playedCup);
  addCat('cup_scorer', 'cup', 'Scored in BUCS Cup', 'Scored in Nat. Championship / Trophy', p => p.scoredCup);

  // 19. Match top scorer
  addCat('match_top_scorer', 'top_scorer', 'Match Top Scorer', 'Led Bristol scoring in a game', p => p.wasMatchTopScorer);

  // 20 & extra #3, #4. Scoring breadth / debut scoring
  addCat('multi_season_scorer', 'multi_scorer', 'Scored in 2+ Seasons', 'Scored across 2+ campaigns', p => p.scoringSeasons.size >= 2);
  addCat('debut_scorer', 'debut_scorer', 'Scored in Debut Season', 'Scored in their 1st BUCS season', p => p.debutSeason && p.scoringSeasons.has(p.debutSeason));
  addCat('scored_3plus_unis', 'uni_spread', 'Scored vs 3+ Unis', 'Scored against 3+ different opponents', p => p.scoredVs.size >= 3);

  // 24 & extra #10, #12. Season volume & consecutive seasons
  addCat('season_5wins', 'season_wins', '5+ Wins in a Season', '5+ BUCS wins in one season', p => p.maxSeasonWins >= 5);
  addCat('season_8apps', 'season_apps', '8+ Apps in a Season', 'Played 8+ BUCS games in one season', p => p.maxSeasonApps >= 8);
  [['2022/23', '2023/24'], ['2023/24', '2024/25'], ['2024/25', '2025/26']].forEach(([s1, s2]) => {
    const short1 = s1.slice(2);
    const short2 = s2.slice(2);
    addCat(`consec_${short1}_${short2}`, 'consecutive', `Played ${short1} & ${short2}`, `Appeared in both ${s1} and ${s2}`, p => p.seasons.has(s1) && p.seasons.has(s2));
  });

  // 25. Away-day scorer
  addCat('away_scorer', 'away', 'Away-Day Scorer', 'Scored in an away match', p => p.scoredAway);

  // 25b. EUSA 2023
  addCat('eusa_2023_app', 'eusa', 'Appeared at EUSA 2023', 'Played at EUSA 2023 (Miskolc)', p => p.eusaApps > 0);
  addCat('eusa_2023_goal', 'eusa', 'Scored at EUSA 2023', 'Scored at EUSA 2023 (Miskolc)', p => p.eusaGoals > 0);
  addCat('eusa_2023_3plus', 'eusa', '3+ Goals at EUSA 2023', 'Scored 3+ goals at EUSA 2023', p => p.eusaGoals >= 3);

  // 26 & extra #13, #14. Name initials & lengths (always enforced >= 3 answers per cell)
  const firstLetterCounts = new Map();
  profiles.forEach(p => {
    const ch = getFirstName(p.name).charAt(0).toUpperCase();
    if (/[A-Z]/.test(ch)) firstLetterCounts.set(ch, (firstLetterCounts.get(ch) || 0) + 1);
  });
  [...firstLetterCounts.entries()]
    .filter(([, cnt]) => cnt >= 10)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 6)
    .forEach(([ch]) => {
      addCat(`init_first_${ch}`, 'initials', `First Name: ${ch}`, `First name starts with ${ch}`, p => getFirstName(p.name).toUpperCase().startsWith(ch), true);
    });

  addCat('init_sur_ag', 'initials', 'Surname: A–G', 'Surname starts with A–G', p => /^[A-G]/i.test(getSurname(p.name)), true);
  addCat('init_sur_hm', 'initials', 'Surname: H–M', 'Surname starts with H–M', p => /^[H-M]/i.test(getSurname(p.name)), true);
  addCat('init_sur_nz', 'initials', 'Surname: N–Z', 'Surname starts with N–Z', p => /^[N-Z]/i.test(getSurname(p.name)), true);
  addCat('name_short_first', 'initials', 'First Name 4 or Fewer Letters', 'First name has 4 or fewer letters', p => getFirstName(p.name).replace(/[^a-z]/gi, '').length <= 4, true);
  addCat('name_long_sur', 'initials', 'Surname 8+ Letters', 'Surname has 8 or more letters', p => getSurname(p.name).replace(/[^a-z]/gi, '').length >= 8, true);

  return cats;
}

function geoShuffle(arr, rng) {
  const rand = rng || Math.random;
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function hasCompleteDistinctSolution(validMap) {
  const cells = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      cells.push(validMap[r][c]);
    }
  }
  cells.sort((a, b) => a.length - b.length);
  const used = new Set();
  function dfs(idx) {
    if (idx === 9) return true;
    const candidates = cells[idx];
    for (let i = 0; i < candidates.length; i++) {
      const name = candidates[i];
      if (!used.has(name)) {
        used.add(name);
        if (dfs(idx + 1)) return true;
        used.delete(name);
      }
    }
    return false;
  }
  return dfs(0);
}

const GRID_FAMILY_STAT_TYPE = {
  squad: 'squad_comp',
  cup: 'squad_comp',
  eusa: 'squad_comp',
  season: 'timeline',
  debut: 'timeline',
  longevity: 'timeline',
  consecutive: 'timeline',
  goals: 'scoring',
  season_goals: 'scoring',
  feat: 'scoring',
  gpg: 'scoring',
  multi_scorer: 'scoring',
  debut_scorer: 'scoring',
  uni_spread: 'scoring',
  top_scorer: 'scoring',
  away: 'scoring',
  apps: 'volume',
  wins: 'volume',
  season_wins: 'volume',
  season_apps: 'volume',
  opp_played: 'opponent',
  opp_scored: 'opponent',
  opp_beat: 'opponent',
  welsh: 'opponent',
  teammate: 'social_name',
  initials: 'social_name'
};

function generateGeoGrid(genderFilter, rng) {
  const profiles = buildGeoGridProfiles(genderFilter);
  const profileOrder = new Map(profiles.map((p, idx) => [p.name, idx]));
  const cats = buildGeoGridCategories(profiles, genderFilter);

  for (let attempt = 0; attempt < 500; attempt++) {
    const shuffled = geoShuffle(cats, rng);
    const picked = [];
    const usedFamilies = new Set();
    const statTypeCounts = {};
    // First 350 attempts strictly pick 1 category from each of the 6 stat types for maximum variety
    const maxPerStatType = attempt < 350 ? 1 : 2;

    for (const c of shuffled) {
      if (usedFamilies.has(c.family)) continue;
      const st = GRID_FAMILY_STAT_TYPE[c.family] || c.family;
      if ((statTypeCounts[st] || 0) >= maxPerStatType) continue;
      picked.push(c);
      usedFamilies.add(c.family);
      statTypeCounts[st] = (statTypeCounts[st] || 0) + 1;
      if (picked.length === 6) break;
    }
    if (picked.length < 6) continue;

    const arranged = geoShuffle(picked, rng);
    const rows = arranged.slice(0, 3);
    const cols = arranged.slice(3, 6);

    let valid = true;
    const validMap = [[], [], []];

    for (let r = 0; r < 3 && valid; r++) {
      for (let c = 0; c < 3 && valid; c++) {
        const rowCat = rows[r];
        const colCat = cols[c];
        const inter = [];
        rowCat.members.forEach(name => {
          if (colCat.members.has(name)) inter.push(name);
        });
        const minNeeded = (rowCat.isInitials || colCat.isInitials) ? 3 : 1;
        if (inter.length < minNeeded) {
          valid = false;
          break;
        }
        inter.sort((a, b) => (profileOrder.get(a) ?? 9999) - (profileOrder.get(b) ?? 9999));
        validMap[r][c] = inter;
      }
    }

    if (valid && hasCompleteDistinctSolution(validMap)) {
      return { profiles, rows, cols, validMap };
    }
  }
  return null;
}

function startGridMode(genderOverride, practice = false) {
  let gender = genderOverride;
  if (!gender) {
    // Sync from Home's dailyCategory when launching from Home
    const dCat = (typeof gameState !== 'undefined' && gameState.dailyCategory) ? gameState.dailyCategory : 'mixed';
    gender = dCat === 'mens' ? 'Open' : (dCat === 'womens' ? 'Female' : 'All');
  }

  const dateStr = getGridTodayDateStr();
  const rng = practice ? Math.random : makeGridRng(`UBSWPC_GRID_V2_${dateStr}_${gender}`);
  const generated = generateGeoGrid(gender, rng);
  if (!generated) return;

  let cells = [
    [{ player: null, status: 'empty' }, { player: null, status: 'empty' }, { player: null, status: 'empty' }],
    [{ player: null, status: 'empty' }, { player: null, status: 'empty' }, { player: null, status: 'empty' }],
    [{ player: null, status: 'empty' }, { player: null, status: 'empty' }, { player: null, status: 'empty' }]
  ];
  let usedPlayers = new Set();
  let guessesLeft = 10;
  let done = false;
  let won = false;
  let feedback = '';

  if (!practice) {
    const saved = loadDailyGridProgress(dateStr, gender);
    if (saved && Array.isArray(saved.cells) && saved.cells.length === 3) {
      cells = saved.cells;
      usedPlayers = new Set(saved.usedPlayers || []);
      guessesLeft = typeof saved.guessesLeft === 'number'
        ? saved.guessesLeft
        : Math.max(0, 10 - usedPlayers.size - (saved.mistakesMade || 0));
      done = !!saved.done;
      won = !!saved.won;
      feedback = saved.feedback || (done ? 'Tap any square to see all valid answers.' : '');
    }
  }

  geoGridState = {
    genderFilter: gender,
    isPractice: !!practice,
    dateStr,
    profiles: generated.profiles,
    rows: generated.rows,
    cols: generated.cols,
    validMap: generated.validMap,
    cells,
    usedPlayers,
    guessesLeft,
    maxGuesses: 10,
    done,
    won,
    activeCell: null,
    feedback
  };

  document.getElementById('homeScreen').style.display = 'none';
  document.getElementById('gameplayContainer').style.display = 'none';
  const guessScreen = document.getElementById('guessScreen');
  if (guessScreen) guessScreen.style.display = 'none';
  const blitzScreen = document.getElementById('blitzScreen');
  if (blitzScreen) blitzScreen.style.display = 'none';
  const gridScreen = document.getElementById('gridScreen');
  if (gridScreen) gridScreen.style.display = 'flex';

  updateSettingsVisibility();
  renderGridScreen();
}

function exitGridMode() {
  closeGridOverlays();
  const gridScreen = document.getElementById('gridScreen');
  if (gridScreen) gridScreen.style.display = 'none';
  returnToHome();
}

function setGridGender(gender) {
  closeGridOverlays();
  // Also keep Home's dailyCategory in sync
  if (typeof gameState !== 'undefined') {
    const cat = gender === 'Open' ? 'mens' : (gender === 'Female' ? 'womens' : 'mixed');
    gameState.dailyCategory = cat;
    try { localStorage.setItem('bristol_daily_category', cat); } catch (e) {}
  }
  startGridMode(gender, geoGridState.isPractice);
}

function closeGridOverlays() {
  geoGridState.activeCell = null;
  const inputEl = document.getElementById('gridSearchInput');
  if (inputEl) inputEl.blur();
  const searchOv = document.getElementById('gridSearchOverlay');
  if (searchOv) searchOv.style.display = 'none';
  const ansOv = document.getElementById('gridAnswersOverlay');
  if (ansOv) ansOv.style.display = 'none';
  if (typeof window !== 'undefined' && window.scrollTo) {
    window.scrollTo(0, 0);
  }
}

function handleGridCellClick(r, c) {
  if (geoGridState.done) {
    openGridAnswersPopup(r, c);
    return;
  }
  const cell = geoGridState.cells[r][c];
  if (cell.status === 'correct') return;
  openGridSearchOverlay(r, c);
}

function openGridSearchOverlay(r, c) {
  geoGridState.activeCell = { r, c };
  const ov = document.getElementById('gridSearchOverlay');
  if (!ov) return;

  const rowCat = geoGridState.rows[r];
  const colCat = geoGridState.cols[c];
  const titleEl = document.getElementById('gridSearchTitle');
  const subEl = document.getElementById('gridSearchSub');
  const inputEl = document.getElementById('gridSearchInput');

  if (titleEl) titleEl.textContent = `${rowCat.label} × ${colCat.label}`;
  if (subEl) subEl.textContent = `${rowCat.sub}  •  ${colCat.sub}`;
  if (inputEl) inputEl.value = '';

  ov.style.display = 'flex';
  renderGridSuggestions('');
  if (inputEl) {
    setTimeout(() => inputEl.focus(), 30);
  }
}

function renderGridSuggestions(query) {
  const listEl = document.getElementById('gridSuggestionsList');
  if (!listEl) return;

  const q = String(query || '').trim().toLowerCase();
  if (!q) {
    listEl.innerHTML = `<div class="grid-suggest-empty">Start typing a player's name...</div>`;
    return;
  }

  const available = geoGridState.profiles.filter(p => !geoGridState.usedPlayers.has(p.name));
  const starts = available.filter(p => p.name.toLowerCase().startsWith(q));
  const contains = available.filter(p => !p.name.toLowerCase().startsWith(q) && p.name.toLowerCase().includes(q));
  const matches = [...starts, ...contains].slice(0, 15);

  if (matches.length === 0) {
    const usedMatch = geoGridState.profiles.some(p => geoGridState.usedPlayers.has(p.name) && p.name.toLowerCase().includes(q));
    listEl.innerHTML = `<div class="grid-suggest-empty">${usedMatch ? 'Already used on this grid.' : 'No matching players found.'}</div>`;
    return;
  }

  const escapeAttr = (s) => String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

  listEl.innerHTML = matches.map(p => {
    const safe = escapeAttr(p.name);
    return `
      <button type="button" class="grid-suggest-item" data-player="${safe}">
        <span class="grid-suggest-name">${safe}</span>
      </button>
    `;
  }).join('');

  listEl.querySelectorAll('.grid-suggest-item').forEach(btn => {
    btn.onclick = () => submitGridPlayerGuess(btn.dataset.player);
  });
}

function submitTopGridSuggestion() {
  const first = document.querySelector('#gridSuggestionsList .grid-suggest-item');
  if (first && first.dataset.player) {
    submitGridPlayerGuess(first.dataset.player);
  }
}

function submitGridPlayerGuess(playerName) {
  if (geoGridState.done || !geoGridState.activeCell) return;
  const { r, c } = geoGridState.activeCell;
  const validList = geoGridState.validMap[r][c];
  const isCorrect = validList.includes(playerName);

  closeGridOverlays();

  geoGridState.guessesLeft = Math.max(0, geoGridState.guessesLeft - 1);

  if (isCorrect) {
    geoGridState.cells[r][c] = { player: playerName, status: 'correct' };
    geoGridState.usedPlayers.add(playerName);

    const solvedCount = geoGridState.usedPlayers.size;
    if (solvedCount === 9) {
      geoGridState.done = true;
      geoGridState.won = true;
      geoGridState.feedback = 'Grid Complete! Tap any square for valid answers.';
    } else if (geoGridState.guessesLeft === 0) {
      geoGridState.done = true;
      geoGridState.won = false;
      geoGridState.feedback = `Out of guesses (${solvedCount}/9) — tap any square for answers.`;
    } else {
      geoGridState.feedback = `Correct — ${playerName} (${solvedCount}/9)`;
    }
    saveDailyGridProgress();
    renderGridScreen();
    return;
  }

  if (geoGridState.guessesLeft === 0) {
    geoGridState.done = true;
    geoGridState.won = false;
    geoGridState.feedback = `Incorrect (${playerName}). Out of guesses — tap any square for answers.`;
  } else {
    geoGridState.feedback = `Incorrect — ${playerName} doesn't fit.`;
  }
  saveDailyGridProgress();
  renderGridScreen();
}

function openGridAnswersPopup(r, c) {
  const ov = document.getElementById('gridAnswersOverlay');
  if (!ov) return;

  const rowCat = geoGridState.rows[r];
  const colCat = geoGridState.cols[c];
  const validList = geoGridState.validMap[r][c];
  const userCell = geoGridState.cells[r][c];

  const titleEl = document.getElementById('gridAnswersTitle');
  const subEl = document.getElementById('gridAnswersSub');
  const listEl = document.getElementById('gridAnswersList');

  if (titleEl) titleEl.textContent = `${rowCat.label} × ${colCat.label}`;
  if (subEl) {
    const yourPart = userCell.player ? `Your answer: ${userCell.player} • ` : '';
    subEl.textContent = `${yourPart}${validList.length} valid player${validList.length === 1 ? '' : 's'}`;
  }

  if (listEl) {
    listEl.innerHTML = validList.map(name => {
      const isYours = userCell.player === name;
      return `
        <div class="grid-answer-row ${isYours ? 'yours' : ''}">
          <span>${name}</span>
          ${isYours ? '<span class="grid-answer-tag">Your pick</span>' : ''}
        </div>
      `;
    }).join('');
  }

  ov.style.display = 'flex';
}

function giveUpGrid() {
  if (geoGridState.done) return;
  geoGridState.done = true;
  geoGridState.won = false;
  geoGridState.feedback = 'Grid ended — tap any square to see all valid answers.';
  saveDailyGridProgress();
  renderGridScreen();
}

function renderGridScreen() {
  const screen = document.getElementById('gridScreen');
  if (!screen) return;

  const solvedCount = geoGridState.usedPlayers.size;

  const genderBtns = ['Open', 'Female', 'All'].map(g => `
    <button type="button" class="grid-scope-pill ${geoGridState.genderFilter === g ? 'active' : ''}" onclick="setGridGender('${g}')">
      ${g === 'Female' ? "Women's" : g}
    </button>
  `).join('');

  const modeBadge = geoGridState.isPractice
    ? 'Practice'
    : formatGridDateShort(geoGridState.dateStr);

  let boardHtml = `<div class="geogrid-corner"></div>`;
  for (let c = 0; c < 3; c++) {
    boardHtml += `
      <div class="geogrid-header geogrid-col-header" title="${geoGridState.cols[c].sub}">
        <span class="geogrid-cat-label">${geoGridState.cols[c].label}</span>
      </div>
    `;
  }

  for (let r = 0; r < 3; r++) {
    boardHtml += `
      <div class="geogrid-header geogrid-row-header" title="${geoGridState.rows[r].sub}">
        <span class="geogrid-cat-label">${geoGridState.rows[r].label}</span>
      </div>
    `;
    for (let c = 0; c < 3; c++) {
      const cell = geoGridState.cells[r][c];
      const count = geoGridState.validMap[r][c].length;
      if (cell.status === 'correct') {
        boardHtml += `
          <button type="button" class="geogrid-cell filled ${geoGridState.done ? 'inspectable' : ''}" data-r="${r}" data-c="${c}" onclick="handleGridCellClick(${r}, ${c})">
            <span class="geogrid-player-name">${cell.player}</span>
            ${geoGridState.done ? `<span class="geogrid-cell-hint">${count} valid</span>` : ''}
          </button>
        `;
      } else if (geoGridState.done) {
        boardHtml += `
          <button type="button" class="geogrid-cell missed inspectable" data-r="${r}" data-c="${c}" onclick="handleGridCellClick(${r}, ${c})">
            <span class="geogrid-missed-label">View</span>
            <span class="geogrid-cell-hint">${count} valid</span>
          </button>
        `;
      } else {
        boardHtml += `
          <button type="button" class="geogrid-cell empty" data-r="${r}" data-c="${c}" onclick="handleGridCellClick(${r}, ${c})" aria-label="${geoGridState.rows[r].label} and ${geoGridState.cols[c].label}">
            <span class="geogrid-plus">+</span>
          </button>
        `;
      }
    }
  }

  let bottomActionHtml = '';
  if (geoGridState.isPractice) {
    bottomActionHtml = `
      <div class="grid-controls-row">
        ${!geoGridState.done ? `<button type="button" class="ghost-btn grid-small-btn" onclick="giveUpGrid()">Give Up</button>` : ''}
        <button type="button" class="ghost-btn grid-primary-btn" onclick="startGridMode(geoGridState.genderFilter, true)">New Practice Grid</button>
        <button type="button" class="ghost-btn grid-small-btn" onclick="startGridMode(geoGridState.genderFilter, false)">Today's Grid</button>
      </div>
    `;
  } else if (geoGridState.done) {
    bottomActionHtml = `
      <div class="grid-controls-row">
        <button type="button" class="ghost-btn grid-primary-btn" onclick="startGridMode(geoGridState.genderFilter, true)">Practice Grid</button>
        <button type="button" class="ghost-btn grid-small-btn" onclick="exitGridMode()">Main Menu</button>
      </div>
    `;
  } else {
    bottomActionHtml = `
      <div class="grid-controls-row">
        <button type="button" class="ghost-btn grid-primary-btn" onclick="giveUpGrid()">Give Up</button>
      </div>
    `;
  }

  screen.innerHTML = `
    <div class="grid-hud">
      <div class="grid-hud-left">
        <span class="grid-title">The Grid</span>
        <span class="grid-mode-badge">${modeBadge}</span>
        <div class="grid-scope-pills">${genderBtns}</div>
      </div>
      <div class="grid-hud-right">
        <button type="button" class="lookup-back-btn" onclick="exitGridMode()">Menu</button>
      </div>
    </div>

    <div class="grid-sub-bar">
      <span class="grid-mistakes">Guesses: ${geoGridState.guessesLeft}</span>
    </div>

    <div class="grid-play-area">
      <div class="geogrid-matrix">${boardHtml}</div>
    </div>

    <div class="grid-bottom-bar">
      <div class="grid-feedback-msg" id="gridFeedbackMsg">${geoGridState.feedback || ''}</div>
      ${bottomActionHtml}
    </div>
  `;
}
