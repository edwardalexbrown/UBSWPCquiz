// GUESS THE PLAYER
// A daily mystery Bristol player, the same for everyone. Each guess shows how the guessed player compares
// on teams, debut, last season, appearances, goals, best single match and captaincy.
// Uses PLAYER_CAREERS from data.js and the daily helpers (seed, day index) from app.js.

const GUESS_MAX = 8;
const GUESS_COLUMNS = [
  { key: 'squads', label: 'Teams' },
  { key: 'debut', label: 'Debut' },
  { key: 'lastSeason', label: 'Last season' },
  { key: 'apps', label: 'Apps' },
  { key: 'goals', label: 'Goals*' },
  { key: 'bestGame', label: 'Best game' },
  { key: 'seasonCount', label: 'Seasons' }
];

let guessState = null;   // { dateStr, category, answer, guesses: [name], done, won, practice }

function guessCategory() {
  return gameState.dailyCategory || 'mixed';
}

function guessCategoryLabel(cat) {
  return cat === 'mens' ? "Open (men's)" : (cat === 'womens' ? "Women's" : 'Mixed');
}

function careersFor(cat) {
  if (typeof PLAYER_CAREERS === 'undefined') return [];
  return PLAYER_CAREERS.filter(p => cat === 'mens' ? p.gender === 'Open' : (cat === 'womens' ? p.gender === 'Female' : true));
}

// Mystery players are regulars people can know: 10+ appearances over 2+ seasons, playing in the last three seasons.
function guessAnswerPool(cat) {
  const recent = ALL_SEASONS[2] || ALL_SEASONS[ALL_SEASONS.length - 1];
  return careersFor(cat).filter(p => p.apps >= 10 && p.seasonCount >= 2 && p.lastSeason >= recent);
}

// One fixed shuffled order per category, walked one step per day, so nobody repeats until everyone has had a turn.
function dailyGuessAnswer(dateStr, cat) {
  if (cat === 'mens' && dateStr === '2026-12-12') {
    const override = careersFor('mens').find(p => p.name === 'Harry McDevitt');
    if (override) return override;
  }
  const pool = [...guessAnswerPool(cat)].sort((a, b) => a.name.localeCompare(b.name));
  if (!pool.length) return null;
  const order = seededShuffle(pool, createSeededRNG(getDailySeed('guess-order-' + cat)));
  const day = getDailyDayIndex(dateStr);
  return order[((day % order.length) + order.length) % order.length];
}

function guessStorageKey(dateStr, cat) {
  return `bristol_guess_${dateStr}_${cat}`;
}

function loadGuessProgress(dateStr, cat) {
  try { return JSON.parse(localStorage.getItem(guessStorageKey(dateStr, cat)) || 'null'); } catch (e) { return null; }
}

function saveGuessProgress() {
  if (!guessState || guessState.practice) return;
  try {
    localStorage.setItem(guessStorageKey(guessState.dateStr, guessState.category),
      JSON.stringify({ guesses: guessState.guesses, done: guessState.done, won: guessState.won }));
  } catch (e) {}
}

function getGuessStreak(cat) {
  try { return JSON.parse(localStorage.getItem('bristol_guess_streak_' + cat) || 'null') || { streak: 0, best: 0, last: '' }; }
  catch (e) { return { streak: 0, best: 0, last: '' }; }
}

function recordGuessResult(won) {
  const cat = guessState.category;
  const s = getGuessStreak(cat);
  if (s.last === guessState.dateStr) return s;
  const yesterday = new Date(guessState.dateStr + 'T12:00:00');
  yesterday.setDate(yesterday.getDate() - 1);
  const yStr = `${yesterday.getFullYear()}-${String(yesterday.getMonth() + 1).padStart(2, '0')}-${String(yesterday.getDate()).padStart(2, '0')}`;
  s.streak = won ? (s.last === yStr ? s.streak + 1 : 1) : 0;
  s.best = Math.max(s.best || 0, s.streak);
  s.last = guessState.dateStr;
  try { localStorage.setItem('bristol_guess_streak_' + cat, JSON.stringify(s)); } catch (e) {}
  return s;
}

// Home-screen line for this mode.
function guessStatusText() {
  const cat = guessCategory();
  const p = loadGuessProgress(getDailyDateStr(), cat);
  return !p || !p.done ? 'Not solved yet' : (p.won ? `Solved in ${p.guesses.length}/${GUESS_MAX}` : 'Missed today');
}

function startGuessGame(practice) {
  const cat = guessCategory();
  const dateStr = getDailyDateStr();
  const answer = practice
    ? (() => { const pool = guessAnswerPool(cat); return pool[Math.floor(Math.random() * pool.length)]; })()
    : dailyGuessAnswer(dateStr, cat);
  const saved = practice ? null : loadGuessProgress(dateStr, cat);
  guessState = { dateStr, category: cat, answer, guesses: saved ? saved.guesses : [], done: saved ? saved.done : false,
                 won: saved ? saved.won : false, practice: !!practice };
  document.getElementById('homeScreen').style.display = 'none';
  document.getElementById('gameplayContainer').style.display = 'none';
  const blitzScreen = document.getElementById('blitzScreen');
  if (blitzScreen) blitzScreen.style.display = 'none';
  const gridScreen = document.getElementById('gridScreen');
  if (gridScreen) gridScreen.style.display = 'none';
  document.getElementById('guessScreen').style.display = 'block';
  updateSettingsVisibility();
  renderGuessScreen();
}

function closeGuessGame() {
  document.getElementById('guessScreen').style.display = 'none';
  returnToHome();
}

function seasonYear(s) { return parseInt(String(s).slice(0, 4), 10); }

// Compare one clue: 'hit' (exact), 'near' (close) or 'miss', plus an arrow saying which way the answer lies.
function compareClue(key, g, a) {
  if (key === 'squads') {
    const same = g.squads.length === a.squads.length && g.squads.every(s => a.squads.includes(s));
    const overlap = g.squads.some(s => a.squads.includes(s));
    return { state: same ? 'hit' : (overlap ? 'near' : 'miss'), text: g.squads.map(s => SQUAD_LABEL[s] || s).join(', '), arrow: '' };
  }
  if (key === 'captain') {
    return { state: g.captain === a.captain ? 'hit' : 'miss', text: g.captain ? 'Yes' : 'No', arrow: '' };
  }
  const near = { debut: 1, lastSeason: 1, apps: 5, goals: 5, bestGame: 1, seasonCount: 1 }[key];
  const gv = (key === 'debut' || key === 'lastSeason') ? seasonYear(g[key]) : g[key];
  const av = (key === 'debut' || key === 'lastSeason') ? seasonYear(a[key]) : a[key];
  const text = (key === 'debut' || key === 'lastSeason') ? g[key].slice(2) : String(g[key]);
  if (gv === av) return { state: 'hit', text, arrow: '' };
  return { state: Math.abs(gv - av) <= near ? 'near' : 'miss', text, arrow: av > gv ? '▲' : '▼' };
}

function renderGuessScreen() {
  const root = document.getElementById('guessScreen');
  const st = guessState;
  if (!st.answer) {
    root.innerHTML = `<div class="guess-wrap"><p>No players to guess for this category.</p><button class="ghost-btn" onclick="closeGuessGame()">Main Menu</button></div>`;
    return;
  }
  const careers = careersFor(st.category);
  const byName = new Map(careers.map(p => [p.name, p]));
  const left = GUESS_MAX - st.guesses.length;
  const dateLabel = formatFixtureDate(st.dateStr);

  const rows = st.guesses.slice().reverse().map(name => {
    const g = byName.get(name);
    if (!g) return '';
    const correct = g.name === st.answer.name;
    const tiles = GUESS_COLUMNS.map(col => {
      const c = compareClue(col.key, g, st.answer);
      return `<div class="guess-tile ${c.state}" title="${col.label}"><span class="guess-tile-label">${col.label}</span><span class="guess-tile-val">${c.text}${c.arrow ? ` <b>${c.arrow}</b>` : ''}</span></div>`;
    }).join('');
    return `<div class="guess-row ${correct ? 'correct' : ''}"><div class="guess-name">${g.name}</div><div class="guess-tiles">${tiles}</div></div>`;
  }).join('');

  let endHtml = '';
  if (st.done) {
    const a = st.answer;
    const streak = getGuessStreak(st.category);
    endHtml = `
      <div class="guess-end">
        <div class="guess-end-title">${st.won ? `Got it in ${st.guesses.length}/${GUESS_MAX}` : 'Out of guesses'}</div>
        <div class="guess-answer">${st.practice ? 'The player' : "Today's player"} was <strong>${a.name}</strong>: ${a.squads.map(s => SQUAD_LABEL[s] || s).join(', ')},
          ${a.debut} to ${a.lastSeason}, ${a.apps} appearances, ${a.goals} goals, best game ${a.bestGame}.</div>
        ${st.practice ? '' : `<div class="guess-streak">Streak ${streak.streak} · best ${streak.best}</div>
        <div class="daily-share-box" id="guessShareText">${guessShareText().replace(/\n/g, '<br>')}</div>
        <button class="outline-btn" id="guessCopyBtn" onclick="copyGuessResult()">Copy result</button>`}
        <button class="ghost-btn" onclick="startGuessGame(true)">Practice with a random player</button>
      </div>`;
  }

  const hint = !st.done && st.guesses.length >= 5
    ? `<div class="guess-hint">Hint: their initials are ${st.answer.name.split(' ').map(w => w[0] + '.').join(' ')}</div>` : '';

  root.innerHTML = `
    <div class="guess-wrap">
      <div class="guess-head">
        <div>
          <h2 class="guess-title">Guess the Player</h2>
          <div class="guess-sub">${st.practice ? 'Practice round' : dateLabel} · ${guessCategoryLabel(st.category)} · ${st.done ? 'finished' : `${left} guess${left === 1 ? '' : 'es'} left`}</div>
        </div>
        <button class="ghost-btn" onclick="closeGuessGame()">Main Menu</button>
      </div>
      <p class="guess-help">Guess a Bristol BUCS player. Green is a match, yellow is close, and ▲▼ show whether the answer is higher or later.
        *Goals count matches with recorded scorers (Men's 1s from 2021/22, Men's 2s from 2022/23, most others from 2023/24).</p>
      ${st.done ? '' : `
      <div class="guess-input-wrap">
        <input type="text" id="guessInput" class="guess-input" placeholder="Type a player's name" autocomplete="off" aria-label="Player name">
        <div class="guess-suggestions" id="guessSuggestions"></div>
      </div>`}
      ${hint}
      ${endHtml}
      <div class="guess-board">${rows}</div>
    </div>`;

  const input = document.getElementById('guessInput');
  if (input) {
    const sugg = document.getElementById('guessSuggestions');
    const refresh = () => {
      const q = input.value.trim().toLowerCase();
      if (!q) { sugg.innerHTML = ''; return; }
      const matches = careers.filter(p => !st.guesses.includes(p.name) &&
        (p.name.toLowerCase().split(/[\s-]+/).some(w => w.startsWith(q)) || (q.length > 2 && p.name.toLowerCase().includes(q))))
        .slice(0, 8);
      sugg.innerHTML = matches.map(p => `<button type="button" class="guess-suggestion" data-name="${p.name.replace(/"/g, '&quot;')}">${p.name}<span>${p.squads.map(s => SQUAD_LABEL[s] || s).join(', ')} · ${p.debut.slice(2)}–${p.lastSeason.slice(2)}</span></button>`).join('');
      sugg.querySelectorAll('.guess-suggestion').forEach(b => { b.onclick = () => submitGuess(b.dataset.name); });
    };
    input.addEventListener('input', refresh);
    input.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        const first = sugg.querySelector('.guess-suggestion');
        if (first) submitGuess(first.dataset.name);
      }
    });
    if (!gameState.isMobileLayout) input.focus();
  }
}

function submitGuess(name) {
  const st = guessState;
  if (!st || st.done || st.guesses.includes(name)) return;
  st.guesses.push(name);
  if (name === st.answer.name) { st.done = true; st.won = true; }
  else if (st.guesses.length >= GUESS_MAX) { st.done = true; st.won = false; }
  if (st.done && !st.practice) recordGuessResult(st.won);
  saveGuessProgress();
  renderGuessScreen();
  const input = document.getElementById('guessInput');
  if (input && !gameState.isMobileLayout) input.focus();
}

function guessShareText() {
  const st = guessState;
  const careers = new Map(careersFor(st.category).map(p => [p.name, p]));
  const emoji = { hit: '🟩', near: '🟨', miss: '⬛' };
  const lines = st.guesses.map(n => GUESS_COLUMNS.map(c => emoji[compareClue(c.key, careers.get(n), st.answer).state]).join(''));
  return `UBSWPC Guess the Player ${formatFixtureDate(st.dateStr)} (${guessCategoryLabel(st.category)}) ${st.won ? st.guesses.length : 'X'}/${GUESS_MAX}\n${lines.join('\n')}\nPlay: ${GAME_URL}`;
}

function copyGuessResult() {
  const text = guessShareText();
  const btn = document.getElementById('guessCopyBtn');
  const onCopied = () => {
    if (btn) btn.textContent = 'Copied';
    setTimeout(() => { if (btn) btn.textContent = 'Copy result'; }, 2000);
  };
  const onFailed = () => {
    if (btn) btn.textContent = 'Select the text above to copy it';
  };
  if (typeof copyTextToClipboard === 'function') {
    copyTextToClipboard(text, onCopied, onFailed);
  } else if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(onCopied).catch(onFailed);
  } else {
    onFailed();
  }
}
