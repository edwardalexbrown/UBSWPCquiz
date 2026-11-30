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
- `data/corrections.json`: hand-entered team sheets that BUCS Play doesn't have (applied on every build)
- `scripts/scrape_bucs_play.js`, `scripts/build_data.py`: refresh the data

## Updating the data

1. Log in to bucs.playwaze.com in Chrome, open DevTools on any BUCS Play page, and paste in `scripts/scrape_bucs_play.js`. It takes 6-8 minutes and downloads `bucs_play_bristol_waterpolo_all.json`.
2. From the repo root: `python scripts/build_data.py path/to/bucs_play_bristol_waterpolo_all.json`
3. Check the coverage table it prints, then commit `data.js`, `match_stats.js` and `data/bucs_play_raw.json`.

For a new season, add its community and team IDs to `S` at the top of the scraper (the comment there says how to find them).

To add scorers from a paper match sheet, add an entry to `data/corrections.json` with the fixture ID (it's in `data/bucs_play_raw.json`) and rebuild.

## Data notes

- Scorers were rarely entered on BUCS Play before 2023/24. Goal questions only use team-seasons where at least 40% of goals have a scorer. The Data button in the game lists what's missing.
- A few BUCS Play sheets have scorers adding up to more than the score. Season totals keep them, as BUCS Play's own tables do, but match questions skip those matches.
- "Michael Sydenham" and "Mikey Sydenham" are treated as one player (`aliases` in `data/corrections.json`).
