"""Build the quiz's data files from a BUCS Play pull.

Usage (from the repo root):
    python scripts/build_data.py <bucs_play_json> [data/corrections.json]

<bucs_play_json> is the file scripts/scrape_bucs_play.js downloads. The script writes:
  data.js                 SEASONS_DATA (per-season team records and player totals), PLAYER_CAREERS, DATA_META
  match_stats.js          MATCH_STATS (every played match, 10/25-goal milestones, single-match peaks)
  data/bucs_play_raw.json the pull without its cached page HTML, kept so the build can be rerun

Everything is derived from the match team sheets, so team records, player totals and match data always agree.
data/corrections.json holds hand-entered team sheets that BUCS Play doesn't have; they are applied on top.
"""
import json
import re
import sys
from collections import defaultdict
from datetime import date, datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1])
CORR = Path(sys.argv[2]) if len(sys.argv) > 2 else ROOT / 'data' / 'corrections.json'

raw = json.loads(SRC.read_text(encoding='utf-8'))
corr = json.loads(CORR.read_text(encoding='utf-8')) if CORR.exists() else {}

FIRST_SEASON = '21-22'          # 19-20 has three men's matches and no women's teams; 20-21 had no BUCS (COVID)
SQUAD = {'1st': 'Open 1', '2nd': 'Open 2', 'w1st': 'Female 1', 'w2nd': 'Female 2'}
GENDER = {'1st': 'Open', '2nd': 'Open', 'w1st': 'Female', 'w2nd': 'Female'}
SCORERS_MIN_COVERAGE = 0.4      # a team-season counts as "scorers recorded" if >= 40% of its goals have a scorer
ALIASES = corr.get('aliases', {})


def season_long(s):             # '25-26' -> '2025/26'
    return '20' + s[:2] + '/' + s[3:] if re.match(r'^\d{2}-\d{2}$', s) else s


def season_key(s):              # '25-26' -> '2025-26'
    return '20' + s[:2] + '-' + s[3:] if re.match(r'^\d{2}-\d{2}$', s) else s


def norm(name):
    k = re.sub(r'\s+', ' ', name).strip().casefold()
    return ALIASES.get(k, k)


CAPTAINS = corr.get('captains', {})                         # 'season|label' -> captain names
NOT_CAPTAINS = {norm(n) for n in corr.get('notCaptains', [])}
DISPLAY_NAMES = {norm(n): n for n in corr.get('displayNames', [])}  # the spelling to show for that player


def title_case(name):
    def word(w):
        parts = []
        for p in w.split('-'):
            if p.lower().startswith('mc') and len(p) > 2:
                parts.append('Mc' + p[2].upper() + p[3:].lower())
            elif p.lower().startswith("o'") and len(p) > 2:
                parts.append("O'" + p[2].upper() + p[3:].lower())
            else:
                parts.append(p[:1].upper() + p[1:].lower())
        return '-'.join(parts)
    return ' '.join(word(w) for w in name.split())


def display(spellings):
    # corrections.json 'displayNames' wins; otherwise prefer a spelling with every word capitalised, then the most frequent one.
    preferred = DISPLAY_NAMES.get(norm(next(iter(spellings))))
    if preferred:
        return preferred

    def ok(n):
        return all(w[:1].isupper() for w in n.split())
    best = max(spellings.items(), key=lambda kv: (ok(kv[0]), kv[1]))[0]
    return best if ok(best) else title_case(best)


def fmt_date(d):
    return datetime.strptime(d, '%Y-%m-%d').strftime('%d %b %Y')


corr_sheets = {(c['season'], c['team'], c['fixtureId']): c for c in corr.get('sheets', [])}
used_corrections = []

# ---------------------------------------------------------------- matches
matches = []          # one per (Bristol team, fixture)
not_played = []
spellings = defaultdict(lambda: defaultdict(int))
team_names = {}
captains_page = defaultdict(set)   # player key -> {(season, label)}

for season, sv in raw['seasons'].items():
    if season < FIRST_SEASON:
        continue
    for label, t in sv['teams'].items():
        team_id = t['teamId'].casefold()
        tname = t.get('name') or ('Bristol ' + label)
        team_names[(season, label)] = tname
        # corrections.json 'captains' replaces the team page's list; 'notCaptains' are never counted as captains.
        captain_names = CAPTAINS.get(f'{season}|{label}', [c['name'] for c in t.get('captains') or []])
        for name in captain_names:
            if norm(name) not in NOT_CAPTAINS:
                captains_page[norm(name)].add((season, label))
        for f in t.get('fixtures') or []:
            m = re.search(r'(\d+)\s*-\s*(\d+)', f['listText'])
            bristol_home = (f['data'].get('homeparticipantid') or '').casefold() == team_id or \
                (not f['data'].get('homeparticipantid') and f['home'] == tname)
            status = 'played'
            if 'Walkover' in f['listText']:
                status = 'walkover'
            elif 'Void' in f['listText']:
                status = 'void'
            elif not m:
                status = 'not played'
            opponent = f['away'] if bristol_home else f['home']
            if status != 'played':
                not_played.append({'season': season, 'team': label, 'date': f['date'], 'opponent': opponent, 'status': status})
                continue
            hs, as_ = int(m.group(1)), int(m.group(2))
            bs, os_ = (hs, as_) if bristol_home else (as_, hs)
            sheets = f.get('sheets') or []
            bsheet = next((s for s in sheets if (s.get('participantId') or '').casefold() == team_id), None)
            players = [{'name': p['name'], 'goals': p['stats'].get('Goals', 0), 'majors': p['stats'].get('Exclusions', 0),
                        'captain': 'Captain' in (p.get('subs') or []),
                        'potm': any('Player of the Match' in x for x in p['stats'].get('_raw', []))}
                       for p in (bsheet['players'] if bsheet else [])]
            source = 'BUCS Play'
            c = corr_sheets.get((season, label, f['fixtureId']))
            if c:
                old = {norm(p['name']): p for p in players}
                players = [{'name': p['name'], 'goals': p['goals'],
                            'majors': p.get('majors', old.get(norm(p['name']), {}).get('majors', 0)),
                            'captain': old.get(norm(p['name']), {}).get('captain', False),
                            'potm': old.get(norm(p['name']), {}).get('potm', False)} for p in c['players']]
                source = c['source']
                used_corrections.append(f"{season} {label} {f['date']} vs {opponent}: {c['source']}")
            for p in players:
                spellings[norm(p['name'])][p['name']] += 1
            matches.append({
                'season': season, 'label': label, 'squad': SQUAD[label], 'gender': GENDER[label], 'teamName': tname,
                'fixtureId': f['fixtureId'], 'date': f['date'], 'competition': f.get('competition') or '',
                'home': bristol_home, 'opponent': opponent, 'bs': bs, 'os': os_,
                'result': 'W' if bs > os_ else 'L' if bs < os_ else 'D',
                'players': players, 'attributed': sum(p['goals'] for p in players), 'source': source,
                'nonBucs': False,
            })

for es in corr.get('extraSeasons', []):
    es_season = es['season']
    es_non_bucs = bool(es.get('nonBucs', True))
    for label, tinfo in (es.get('teams') or {}).items():
        tname = tinfo.get('name') or ('Bristol ' + label)
        team_names[(es_season, label)] = tname
    for em in es.get('matches') or []:
        label = em['team']
        tname = team_names[(es_season, label)]
        players = [{'name': p['name'], 'goals': p.get('goals', 0), 'majors': p.get('majors', 0),
                    'captain': False, 'potm': False} for p in (em.get('players') or [])]
        for p in players:
            spellings[norm(p['name'])][p['name']] += 1
        bs, os_ = int(em['bs']), int(em['os'])
        matches.append({
            'season': es_season, 'label': label, 'squad': SQUAD[label], 'gender': GENDER[label], 'teamName': tname,
            'fixtureId': em['fixtureId'], 'date': em['date'], 'competition': em.get('competition') or '',
            'home': bool(em.get('home', True)), 'opponent': em['opponent'], 'bs': bs, 'os': os_,
            'result': 'W' if bs > os_ else 'L' if bs < os_ else 'D',
            'players': players, 'attributed': sum(p['goals'] for p in players), 'source': em.get('source', es_season),
            'nonBucs': es_non_bucs,
        })

matches.sort(key=lambda m: (m['date'], m['label']))
missing_corr = set(corr_sheets) - {(m['season'], m['label'], m['fixtureId']) for m in matches if m['source'] != 'BUCS Play'}
if missing_corr:
    print('!! corrections not applied (fixture not found or not played):', missing_corr)

# Scorer coverage per team-season decides which seasons' goals the quiz may use.
cov = defaultdict(lambda: {'played': 0, 'sheets': 0, 'withScorers': 0, 'goals': 0, 'attributed': 0})
for m in matches:
    c = cov[(m['season'], m['label'])]
    c['played'] += 1
    c['sheets'] += bool(m['players'])
    c['withScorers'] += m['attributed'] > 0
    c['goals'] += m['bs']
    c['attributed'] += m['attributed']
recorded = {k: (v['attributed'] / v['goals'] if v['goals'] else 0) >= SCORERS_MIN_COVERAGE for k, v in cov.items()}
for m in matches:
    # Match-level questions need a trustworthy sheet: scorers entered, and not adding up to more than the score
    # (BUCS Play has a few sheets like that). Season totals still count them, as BUCS Play's own tables do.
    m['scorersRecorded'] = recorded[(m['season'], m['label'])] and 0 < m['attributed'] <= m['bs']

# ---------------------------------------------------------------- per-season data (SEASONS_DATA)
seasons_data = {}
for season, sv in raw['seasons'].items():
    if season < FIRST_SEASON:
        continue
    sm = [m for m in matches if m['season'] == season]
    teams = []
    for label in sv['teams']:
        tm = [m for m in sm if m['label'] == label]
        if not tm:
            continue
        rec = {'wins': sum(m['result'] == 'W' for m in tm), 'draws': sum(m['result'] == 'D' for m in tm),
               'losses': sum(m['result'] == 'L' for m in tm), 'goalsFor': sum(m['bs'] for m in tm),
               'goalsAgainst': sum(m['os'] for m in tm)}
        teams.append({'name': team_names[(season, label)], 'teamId': sv['teams'][label]['teamId'], 'gender': GENDER[label],
                      'squad': SQUAD[label], 'record': rec, 'scorersRecorded': recorded[(season, label)]})
    players = {}
    for m in sm:
        for p in m['players']:
            k = norm(p['name'])
            if k not in players:
                players[k] = {'name': display(spellings[k]), 'gender': m['gender'], 'teams': [],
                              'appearances': 0, 'goals': 0, 'goalApps': 0, 'wins': 0, 'draws': 0, 'losses': 0,
                              'majors': 0, 'squadGoals': {}, 'squadAppearances': {}, 'squadGoalApps': {}}
            r = players[k]
            if m['teamName'] not in r['teams']:
                r['teams'].append(m['teamName'])
            r['appearances'] += 1
            r[{'W': 'wins', 'D': 'draws', 'L': 'losses'}[m['result']]] += 1
            r['majors'] += p['majors']
            for key in (m['teamName'], m['squad']):
                r['squadAppearances'][key] = r['squadAppearances'].get(key, 0) + 1
                r['squadGoals'].setdefault(key, 0)
                r['squadGoalApps'].setdefault(key, 0)
            if recorded[(season, m['label'])]:
                r['goals'] += p['goals']
                r['goalApps'] += 1
                for key in (m['teamName'], m['squad']):
                    r['squadGoals'][key] += p['goals']
                    r['squadGoalApps'][key] += 1
            if m['gender'] != r['gender']:
                print(f"!! {r['name']} appears for both Open and Women's teams in {season}")
    plist = sorted(players.values(), key=lambda r: (-r['goals'], -r['appearances'], r['name']))
    for r in plist:
        r['goalsPerAppearance'] = round(r['goals'] / r['goalApps'], 3) if r['goalApps'] else 0
        r['winRatio'] = round(r['wins'] / r['appearances'], 3) if r['appearances'] else 0
    sk = season_key(season)
    seasons_data[sk] = {'season': season_long(season), 'communityId': sv.get('communityId'),
                        'communitySlug': (sv.get('root') or '/').split('/')[1],
                        'goalsRecorded': any(t['scorersRecorded'] for t in teams), 'teams': teams, 'players': plist}

for es in corr.get('extraSeasons', []):
    es_season = es['season']
    es_key = es.get('seasonKey') or season_key(es_season)
    es_non_bucs = bool(es.get('nonBucs', True))
    sm = [m for m in matches if m['season'] == es_season]
    teams = []
    for label, tinfo in (es.get('teams') or {}).items():
        tm = [m for m in sm if m['label'] == label]
        if not tm:
            continue
        rec = {'wins': sum(m['result'] == 'W' for m in tm), 'draws': sum(m['result'] == 'D' for m in tm),
               'losses': sum(m['result'] == 'L' for m in tm), 'goalsFor': sum(m['bs'] for m in tm),
               'goalsAgainst': sum(m['os'] for m in tm)}
        teams.append({'name': team_names[(es_season, label)], 'teamId': tinfo.get('teamId', f'{es_key}-{label}'),
                      'gender': GENDER[label], 'squad': SQUAD[label], 'record': rec,
                      'scorersRecorded': recorded[(es_season, label)]})
    players = {}
    for m in sm:
        for p in m['players']:
            k = norm(p['name'])
            if k not in players:
                players[k] = {'name': display(spellings[k]), 'gender': m['gender'], 'teams': [],
                              'appearances': 0, 'goals': 0, 'goalApps': 0, 'wins': 0, 'draws': 0, 'losses': 0,
                              'majors': 0, 'squadGoals': {}, 'squadAppearances': {}, 'squadGoalApps': {}}
            r = players[k]
            if m['teamName'] not in r['teams']:
                r['teams'].append(m['teamName'])
            r['appearances'] += 1
            r[{'W': 'wins', 'D': 'draws', 'L': 'losses'}[m['result']]] += 1
            r['majors'] += p['majors']
            for key in (m['teamName'], m['squad']):
                r['squadAppearances'][key] = r['squadAppearances'].get(key, 0) + 1
                r['squadGoals'].setdefault(key, 0)
                r['squadGoalApps'].setdefault(key, 0)
            if recorded[(es_season, m['label'])]:
                r['goals'] += p['goals']
                r['goalApps'] += 1
                for key in (m['teamName'], m['squad']):
                    r['squadGoals'][key] += p['goals']
                    r['squadGoalApps'][key] += 1
    plist = sorted(players.values(), key=lambda r: (-r['goals'], -r['appearances'], r['name']))
    for r in plist:
        r['goalsPerAppearance'] = round(r['goals'] / r['goalApps'], 3) if r['goalApps'] else 0
        r['winRatio'] = round(r['wins'] / r['appearances'], 3) if r['appearances'] else 0
    seasons_data[es_key] = {'season': es_season, 'communityId': None, 'communitySlug': es_key.lower().replace(' ', '-'),
                            'nonBucs': es_non_bucs,
                            'goalsRecorded': any(t['scorersRecorded'] for t in teams), 'teams': teams, 'players': plist}

# ---------------------------------------------------------------- MATCH_STATS
def roster_out(m):
    rows = sorted(({'name': display(spellings[norm(p['name'])]), 'goals': p['goals']} for p in m['players']),
                  key=lambda r: -r['goals'])
    return rows


match_out = []
for m in matches:
    roster = roster_out(m)
    scorers = [r for r in roster if r['goals'] > 0] if m['scorersRecorded'] else []
    match_out.append({
        'season': m['season'], 'date': m['date'], 'formattedDate': fmt_date(m['date']),
        'bristolTeam': m['teamName'], 'squad': m['squad'], 'gender': m['gender'], 'competition': m['competition'],
        'opponent': m['opponent'], 'isHome': m['home'],
        'venue': ('home vs ' if m['home'] else 'away at ') + m['opponent'],
        'bristolScore': m['bs'], 'oppScore': m['os'], 'score': f"{m['bs']} - {m['os']}", 'result': m['result'],
        'scorersRecorded': m['scorersRecorded'],
        'roster': roster if m['scorersRecorded'] else [{'name': r['name'], 'goals': 0} for r in roster],
        'rosterHasGoals': m['scorersRecorded'],
        'topScorer': scorers[0] if scorers else None,
        'runnerUp': scorers[1] if len(scorers) > 1 else None,
        'source': m['source'],
        'nonBucs': m.get('nonBucs', False),
    })

# Milestones and peaks only use matches whose scorers were recorded, counting appearances from the
# first such match so missing pre-2023 scoresheets don't inflate the count.
by_player = defaultdict(list)
for m in matches:
    if not m['scorersRecorded']:
        continue
    for p in m['players']:
        by_player[norm(p['name'])].append((m, p['goals']))
milestones = {10: [], 25: []}
peaks = []
for k, rows in by_player.items():
    name = display(spellings[k])
    cum = 0
    hit = set()
    for i, (m, g) in enumerate(rows, 1):
        cum += g
        for target in (10, 25):
            if cum >= target and target not in hit:
                hit.add(target)
                milestones[target].append({'apps': i, 'cumGoals': cum, 'player': name, 'opponent': m['opponent'],
                                           'date': fmt_date(m['date']), 'bristolTeam': m['teamName'],
                                           'gender': m['gender'], 'season': m['season']})
    best = max(rows, key=lambda mg: (mg[1], -int(mg[0]['date'].replace('-', ''))))
    if best[1] >= 1:
        m = best[0]
        peaks.append({'season': m['season'], 'name': name, 'goals': best[1], 'opponent': m['opponent'],
                      'date': fmt_date(m['date']), 'bristolTeam': m['teamName'], 'gender': m['gender'],
                      'venue': ('home vs ' if m['home'] else 'away at ') + m['opponent']})
for t in milestones:
    milestones[t].sort(key=lambda r: (r['apps'], r['player']))
peaks.sort(key=lambda r: (-r['goals'], r['name']))

# ---------------------------------------------------------------- careers (guess-the-player game + overall career totals, incl. EUSA 2023)
def season_sort_key(s):
    return '22-23z' if s == 'EUSA 2023' else s

careers = {}
for m in matches:
    for p in m['players']:
        k = norm(p['name'])
        c = careers.setdefault(k, {'name': display(spellings[k]), 'gender': defaultdict(int), 'squads': defaultdict(int),
                                   'seasons': set(), 'apps': 0, 'goals': 0, 'bestGame': 0, 'majors': 0, 'potm': 0})
        c['gender'][m['gender']] += 1
        c['squads'][m['squad']] += 1
        c['seasons'].add(m['season'])
        c['apps'] += 1
        c['majors'] += p['majors']
        c['potm'] += p['potm']
        if recorded[(m['season'], m['label'])]:
            c['goals'] += p['goals']
            c['bestGame'] = max(c['bestGame'], p['goals'])
career_list = []
for k, c in careers.items():
    seasons = sorted(c['seasons'], key=season_sort_key)
    career_list.append({
        'name': c['name'], 'gender': max(c['gender'], key=c['gender'].get),
        'squads': sorted(c['squads'], key=lambda s: ['Open 1', 'Open 2', 'Female 1', 'Female 2'].index(s)),
        'mainSquad': max(c['squads'], key=c['squads'].get),
        'squadApps': dict(c['squads']), 'debut': season_long(seasons[0]), 'lastSeason': season_long(seasons[-1]),
        'seasonCount': len(seasons), 'apps': c['apps'], 'goals': c['goals'], 'bestGame': c['bestGame'],
        'majors': c['majors'], 'captain': bool(captains_page.get(k)),
        'captainSeasons': sorted((season_long(s) for s, _ in captains_page.get(k, set())), key=season_sort_key),
    })
career_list.sort(key=lambda r: (-r['apps'], r['name']))

# ---------------------------------------------------------------- coverage notes for the Data panel
gaps = []
for m in matches:
    if m.get('nonBucs') or m['season'] < '23-24':
        continue
    why = None
    if not m['players']:
        why = 'No Bristol team sheet on BUCS Play'
    elif m['bs'] > 0 and m['attributed'] < m['bs'] * 0.5:
        why = (f"Scorers entered for {m['attributed']} of {m['bs']} goals" if m['attributed'] else 'No scorers entered')
    elif m['attributed'] > m['bs']:
        why = f"Scorers add up to {m['attributed']} goals but Bristol scored {m['bs']}"
    if why:
        gaps.append({'season': season_long(m['season']), 'team': m['teamName'], 'date': fmt_date(m['date']),
                     'opponent': m['opponent'], 'score': f"{m['bs']}-{m['os']}", 'note': why})
for n in not_played:
    if n['season'] >= '23-24' and n['status'] in ('walkover', 'void'):
        gaps.append({'season': season_long(n['season']), 'team': team_names[(n['season'], n['team'])],
                     'date': fmt_date(n['date']), 'opponent': n['opponent'], 'score': '', 'note': n['status'].title() + ' (not counted)'})
coverage = [{'season': season_long(s), 'team': team_names[(s, l)], **v, 'scorersRecorded': recorded[(s, l)]}
            for (s, l), v in sorted(cov.items())]
meta = {'scrapedAt': raw.get('scrapedAt'), 'builtAt': datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%MZ'),
        'scorerThreshold': SCORERS_MIN_COVERAGE, 'coverage': coverage, 'gaps': gaps, 'corrections': used_corrections}

# ---------------------------------------------------------------- write
def js_const(name, obj):
    return f'const {name} = ' + json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + ';\n'


header = '// Generated by scripts/build_data.py from the BUCS Play pull. Do not edit by hand: change data/corrections.json and rebuild.\n'
(ROOT / 'data.js').write_text(header + js_const('SEASONS_DATA', seasons_data) + js_const('PLAYER_CAREERS', career_list)
                              + js_const('DATA_META', meta)
                              + "if (typeof module !== 'undefined' && module.exports) { module.exports = { SEASONS_DATA, PLAYER_CAREERS, DATA_META }; }\n",
                              encoding='utf-8', newline='\n')
(ROOT / 'match_stats.js').write_text(header + js_const('MATCH_STATS', {'matches': match_out, 'milestones10': milestones[10],
                                                                       'milestones25': milestones[25], 'peaks': peaks}),
                                     encoding='utf-8', newline='\n')
slim = ROOT / 'data' / 'bucs_play_raw.json'
if SRC.resolve() != slim.resolve():
    slim.parent.mkdir(exist_ok=True)
    slim.write_text(json.dumps({k: v for k, v in raw.items() if k != 'raw'}, ensure_ascii=False), encoding='utf-8')

# ---------------------------------------------------------------- report
print(f"scraped {raw.get('scrapedAt')}: {len(matches)} played matches, {len(career_list)} players")
for c in coverage:
    print(f"  {c['season']} {c['team']:<18} played {c['played']:2}  sheets {c['sheets']:2}  goals {c['attributed']:3}/{c['goals']:3}"
          f"  {'scorers recorded' if c['scorersRecorded'] else '-'}")
print('corrections applied:', *used_corrections, sep='\n  ')
keys = sorted(spellings)
print('possible duplicate players (same surname and first initial):')
for i, a in enumerate(keys):
    for b in keys[i + 1:]:
        if a.split()[-1] == b.split()[-1] and a[0] == b[0]:
            print(f'  {dict(spellings[a])} ~ {dict(spellings[b])}')
