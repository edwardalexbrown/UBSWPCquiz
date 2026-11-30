# UBSWPC Mastermind

A quiz on University of Bristol water polo stats from BUCS Play: Open and Women's 1st and 2nd teams, 2021/22 onwards. It's a static site (GitHub Pages), with no build step for the site itself.

## Game modes

- **Milestones / Classic Endless:** keep answering to build a streak. Difficulty: Easy uses regulars and clear-cut answers, Hard uses anyone and close answers, Increasing moves from easy to hard as your streak grows. In Milestones, the question guarding each extra life is one step harder.
- **Daily Quiz:** 5 questions, the same for everyone each day, getting harder from Q1 to Q5.
- **Guess the Player:** a daily mystery player. Each guess shows how close it is on teams, debut, last season, appearances, goals, best game and seasons played.

Settings > Layout switches between the laptop layout (drag and drop) and the phone layout (big buttons, tap to rank). Auto picks one from the device.

## Files

- `index.html`, `style.css`, `app.js` (quiz), `guess.js` (Guess the Player)
- `data.js`, `match_stats.js`: generated. Don't edit them by hand.
- `data/bucs_play_raw.json`: the BUCS Play pull they're built from
- `data/corrections.json`: club data that overrides or fills in BUCS Play, applied on every build: team sheets (`sheets`, with goals and optional `majors`), captains (`captains`, `notCaptains`), name merges (`aliases`) and preferred spellings (`displayNames`)
- `scripts/scrape_bucs_play.js`, `scripts/build_data.py`: refresh the data

## Updating the data

1. Log in to bucs.playwaze.com in Chrome, open DevTools on any BUCS Play page, and paste in `scripts/scrape_bucs_play.js`. It takes 6-8 minutes and downloads `bucs_play_bristol_waterpolo_all.json`.
2. From the repo root: `python scripts/build_data.py path/to/bucs_play_bristol_waterpolo_all.json`
3. Check the coverage table it prints, then commit `data.js`, `match_stats.js` and `data/bucs_play_raw.json`.

For a new season, add its community and team IDs to `S` at the top of the scraper (the comment there says how to find them).

To add scorers from a paper match sheet, add an entry to `data/corrections.json` with the fixture ID (it's in `data/bucs_play_raw.json`) and rebuild.

## Data notes

- Scorers were rarely entered on BUCS Play before 2023/24. Goal questions only use team-seasons where at least 40% of goals have a scorer. The Data button in the game lists what's missing.
- Men's 2022/23 goals and majors come from Jude Tinkler-Davies's season stats sheet, as used in the club's merged men's data (Nov 2026). Its figures are kept where they don't add up to the score (1st team at Imperial 29 v 28, 2nd team v UWE 10 v 9, 2nd team v Cardiff Met 8 v 12).
- Men's captains for 2021/22 to 2025/26 follow the club's list rather than the BUCS Play team pages. Tom Barnard is never counted as a captain: he's listed on BUCS Play only so he can enter results.
- A few BUCS Play sheets have scorers adding up to more than the score. Season totals keep them, as BUCS Play's own tables do, but match questions skip those matches.
- "Michael Sydenham" and "Mikey Sydenham" are treated as one player and shown as Mikey (`aliases` and `displayNames` in `data/corrections.json`).
