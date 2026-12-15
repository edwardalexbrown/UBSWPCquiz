// UNIVERSITY OF BRISTOL WATER POLO — STATISTICAL ASSESSMENT ENGINE
// 100% PURE DYNAMIC GENERATION DERIVED DIRECTLY FROM SCRAPED SEASONS_DATA

function safeStorageGet(key, fallback = null) {
  try {
    const val = localStorage.getItem(key);
    return val !== null && val !== undefined ? val : fallback;
  } catch (e) {
    return fallback;
  }
}

function safeStorageSet(key, value) {
  try {
    localStorage.setItem(key, String(value));
    return true;
  } catch (e) {
    return false;
  }
}

// Link added to the end of copied daily results so friends can tap it to play.
const GAME_URL = 'https://edwardalexbrown.github.io/UBSWPCquiz/';

function copyTextToClipboard(text, onSuccess, onFail) {
  const fallbackCopy = () => {
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      ta.style.pointerEvents = 'none';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand && document.execCommand('copy');
      document.body.removeChild(ta);
      if (ok) { if (onSuccess) onSuccess(); }
      else if (onFail) onFail();
    } catch (e) {
      if (onFail) onFail();
    }
  };
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      if (onSuccess) onSuccess();
    }).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
}

let gameState = {
  gameMode: 'milestones', // 'milestones', 'endless', or 'daily'
  activeSeasons: ['2026/27', '2025/26', '2024/25', '2023/24', '2022/23', '2021/22'],
  layoutMode: 'auto',      // 'auto', 'desktop' or 'mobile' (Settings > Layout)
  isMobileLayout: false,
  levelOverride: null,     // fixed difficulty while the daily quiz is generated
  activeTeams: ['Open 1', 'Open 2', 'Female 1', 'Female 2'],
  statlineShowTeams: true,
  graphicsStyle: 'classic',
  theme: 'light',
  nightMode: false,
  difficulty: 'easy', // 'easy', 'hard', 'increasing'
  dailyCategory: safeStorageGet('bristol_daily_category', 'mixed'), // 'mixed', 'mens', 'womens'
  // Results & records types (match scores, win percentages) are off by default: hard to know, little fun.
  allowedQTypes: [
    'game_top_scorer',
    'higher_peak_season',
    'single_game_peak',
    'head_to_head',
    'squad_season_top_scorer',
    'squad_season_highest_gpg',
    'efficiency_benchmark',
    'total_caps_comparison',
    'stat_sheet_guess',
    'squad_sorting',
    'ordering',
    'group_combined',
    'season_peak',
    'missing_starter',
    'dual_citizen',
    'over_under_season_goals',
    'over_under_game_goals',
    'century_milestone_race',
    'dynamic_duos'
  ],
  lives: 1,
  currentStreak: 0,
  highScores: {
    endless: 0,
    milestones: 0,
    daily: 0
  },
  // Milestones Tracker State
  milestoneState: {
    intervalLength: 3,      // starts at 3, increases by 1 after each heart
    intervalProgress: 0,    // 0 to intervalLength - 1
    intervalStartQuestion: 1,
    justEarnedHeart: false
  },
  // Daily Quiz State (5 timed questions, deterministic per calendar date)
  dailyState: {
    dateStr: '',
    questionIndex: 0,
    totalQuestions: 5,
    questions: [],
    score: 0,
    totalTimeMs: 0,
    results: []
  },
  questionStartTime: 0,
  dailyTimerInterval: null,
  currentQuestion: null,
  isAnswered: false,
  filteredPlayers: [],
  filteredTeams: [],
  recentQuestionSignatures: [] // Anti-repeat sliding memory buffer (last 25 questions)
};

const MAX_RECENT_SIGNATURES = 25;

// HELPER: STRICT PROPER TITLE-CASING FOR ALL PLAYER NAMES
function toTitleCase(str) {
  if (!str) return '';
  return str
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .map(word => {
      return word
        .split('-')
        .map(part => {
          if (!part) return '';
          if (part.startsWith("mc") && part.length > 2) {
            return 'Mc' + part.charAt(2).toUpperCase() + part.slice(3);
          }
          if (part.startsWith("o'") && part.length > 2) {
            return "O'" + part.charAt(2).toUpperCase() + part.slice(3);
          }
          return part.charAt(0).toUpperCase() + part.slice(1);
        })
        .join('-');
    })
    .join(' ');
}

// Ensure all names in MATCH_STATS are properly Title-Cased at load time
function normalizeMatchStatsNames() {
  if (typeof MATCH_STATS === 'undefined' || !MATCH_STATS) return;
  if (Array.isArray(MATCH_STATS.matches)) {
    MATCH_STATS.matches.forEach(m => {
      if (m.topScorer && m.topScorer.name) m.topScorer.name = toTitleCase(m.topScorer.name);
      if (m.runnerUp && m.runnerUp.name) m.runnerUp.name = toTitleCase(m.runnerUp.name);
      if (Array.isArray(m.roster)) {
        m.roster.forEach(r => {
          if (r && r.name) r.name = toTitleCase(r.name);
        });
      }
    });
  }
  ['milestones10', 'milestones25', 'peaks'].forEach(key => {
    if (Array.isArray(MATCH_STATS[key])) {
      MATCH_STATS[key].forEach(p => {
        if (p && p.player) p.player = toTitleCase(p.player);
        if (p && p.name) p.name = toTitleCase(p.name);
      });
    }
  });
}
normalizeMatchStatsNames();

// THEME (LIGHT / DARK / MAROON) & GRAPHICS STYLE (CLASSIC VS MODERN VS ACCESSIBILITY)
function initThemeAndGraphics() {
  const savedGraphics = safeStorageGet('bristol_waterpolo_graphics', 'classic');
  const savedTheme = safeStorageGet('bristol_waterpolo_theme', 'maroon');

  if (savedGraphics === 'accessibility' || savedGraphics === 'accesibility') {
    setColorTheme('light', false);
    setGraphicsStyle('accessibility', false);
  } else {
    setColorTheme(savedTheme, false);
    setGraphicsStyle(savedGraphics, false);
  }
}

function cycleTheme() {
  const current = gameState.theme || (document.body.classList.contains('dark-mode') ? 'dark' : (document.body.classList.contains('theme-maroon') ? 'maroon' : 'light'));
  if (current === 'light') {
    setColorTheme('dark', true);
  } else if (current === 'dark') {
    setColorTheme('maroon', true);
  } else {
    setColorTheme('light', true);
  }
}

function toggleNightMode() {
  cycleTheme();
}

function setNightMode(enableDark, save = true) {
  setColorTheme(enableDark ? 'dark' : 'light', save);
}

function syncSafariThemeColor(effectiveTheme) {
  const bg = effectiveTheme === 'dark' ? '#0d1117' : (effectiveTheme === 'maroon' ? '#6d1a34' : '#ffffff');
  document.documentElement.style.backgroundColor = bg;
  document.body.style.backgroundColor = bg;
  document.documentElement.style.colorScheme = effectiveTheme === 'light' ? 'light' : 'dark';
  // Replace <meta name="theme-color"> so iOS Safari repaints the bottom address bar immediately
  document.querySelectorAll('meta[name="theme-color"]').forEach(el => el.remove());
  const meta = document.createElement('meta');
  meta.name = 'theme-color';
  meta.content = bg;
  document.head.appendChild(meta);
}

function setColorTheme(theme, save = true) {
  const validTheme = (theme === 'dark') ? 'dark' : ((theme === 'maroon') ? 'maroon' : 'light');
  gameState.theme = validTheme;
  gameState.nightMode = (validTheme === 'dark');

  document.body.classList.remove('dark-mode', 'theme-maroon');
  const effectiveTheme = (gameState.graphicsStyle === 'accessibility') ? 'light' : validTheme;
  if (effectiveTheme === 'dark') {
    document.body.classList.add('dark-mode');
  } else if (effectiveTheme === 'maroon') {
    document.body.classList.add('theme-maroon');
  }
  syncSafariThemeColor(effectiveTheme);

  const moonIcon = document.getElementById('nightModeIconMoon');
  const sunIcon = document.getElementById('nightModeIconSun');
  const maroonIcon = document.getElementById('nightModeIconMaroon');
  const toggleBtn = document.getElementById('nightModeToggleBtn');

  if (moonIcon) moonIcon.style.display = 'none';
  if (sunIcon) sunIcon.style.display = 'none';
  if (maroonIcon) maroonIcon.style.display = 'none';

  if (toggleBtn) {
    if (validTheme === 'light') {
      if (moonIcon) moonIcon.style.display = 'block';
      toggleBtn.setAttribute('title', 'Switch to Dark Mode');
      toggleBtn.setAttribute('aria-label', 'Switch to Dark Mode');
    } else if (validTheme === 'dark') {
      if (maroonIcon) maroonIcon.style.display = 'block';
      else if (sunIcon) sunIcon.style.display = 'block';
      toggleBtn.setAttribute('title', 'Switch to Maroon Mode');
      toggleBtn.setAttribute('aria-label', 'Switch to Maroon Mode');
    } else { // maroon
      if (sunIcon) sunIcon.style.display = 'block';
      toggleBtn.setAttribute('title', 'Switch to Light Mode');
      toggleBtn.setAttribute('aria-label', 'Switch to Light Mode');
    }
  }

  if (save) {
    safeStorageSet('bristol_waterpolo_theme', validTheme);
  }
}

function setGraphicsStyle(style, save = true) {
  const validStyle = (style === 'accessibility' || style === 'accesibility') ? 'accessibility' : 'classic';
  gameState.graphicsStyle = validStyle;

  document.body.classList.remove('graphics-modern', 'graphics-classic', 'graphics-accessibility');
  document.body.classList.add(`graphics-${validStyle}`);

  // Remove light/dark theme setting while in accessibility mode
  const headerThemeBtn = document.getElementById('nightModeToggleBtn');
  if (validStyle === 'accessibility') {
    if (headerThemeBtn) headerThemeBtn.style.display = 'none';
    document.body.classList.remove('dark-mode', 'theme-maroon');
  } else {
    if (headerThemeBtn) headerThemeBtn.style.display = 'inline-flex';
    const activeTheme = safeStorageGet('bristol_waterpolo_theme', 'maroon');
    setColorTheme(activeTheme, false);
  }

  const videoContainer = document.getElementById('accessibilityVideoContainer');
  if (videoContainer) {
    if (validStyle === 'accessibility') {
      loadAccessibilityVideo();
    } else {
      videoContainer.style.display = 'none';
      videoContainer.innerHTML = '';
    }
  }

  const radio = document.querySelector(`input[name="graphicsStyle"][value="${validStyle}"]`);
  if (radio) radio.checked = true;

  if (save) {
    safeStorageSet('bristol_waterpolo_graphics', validStyle);
  }
}

function loadAccessibilityVideo() {
  const videoContainer = document.getElementById('accessibilityVideoContainer');
  if (!videoContainer) return;
  videoContainer.style.display = 'block';

  if (videoContainer.querySelector('video') || videoContainer.querySelector('iframe') || videoContainer.querySelector('.accessibility-video-fallback')) {
    return;
  }

  videoContainer.innerHTML = `<div class="accessibility-video-box" id="accessibilityVideoBox"></div>`;
  const box = document.getElementById('accessibilityVideoBox');

  // 1. Try local HTML5 video (assets/subway_surfers.mp4) first
  const localVideo = document.createElement('video');
  localVideo.id = 'accessibilityVideo';
  localVideo.src = 'assets/subway_surfers.mp4';
  localVideo.autoplay = true;
  localVideo.loop = true;
  localVideo.muted = true;
  localVideo.playsInline = true;
  localVideo.setAttribute('playsinline', '');
  localVideo.setAttribute('webkit-playsinline', '');
  localVideo.setAttribute('muted', '');

  let isLocalSuccess = false;

  localVideo.oncanplay = () => {
    isLocalSuccess = true;
    localVideo.play().catch(() => {});
  };

  localVideo.onerror = () => {
    if (isLocalSuccess) return;
    // Local video not found or failed to play: fallback to YouTube embed or fallback card
    showIframeOrFallback(box);
  };

  box.appendChild(localVideo);
}

function showIframeOrFallback(box) {
  if (!box) box = document.getElementById('accessibilityVideoBox');
  if (!box) return;

  // Under file://, YouTube embed is blocked by Error 153; show fallback link directly
  if (window.location.protocol === 'file:') {
    showAccessibilityFallback(box);
    return;
  }

  const originParam = (window.location.protocol.startsWith('http') && window.location.origin)
    ? `&origin=${encodeURIComponent(window.location.origin)}`
    : '';

  box.innerHTML = `
    <iframe 
      id="accessibilityIframe"
      src="https://www.youtube-nocookie.com/embed/eRXE8Aebp7s?autoplay=1&mute=1&loop=1&playlist=eRXE8Aebp7s&playsinline=1&enablejsapi=1${originParam}" 
      title="Accessibility Focus Video" 
      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" 
      allowfullscreen
      referrerpolicy="strict-origin-when-cross-origin">
    </iframe>
  `;
}

function showAccessibilityFallback(box) {
  if (!box) box = document.getElementById('accessibilityVideoBox');
  if (box && !box.querySelector('.accessibility-video-fallback')) {
    box.innerHTML = `
      <div class="accessibility-video-fallback">
        <div style="font-size:0.75rem; font-weight:700; margin-bottom:4px; color:#fff;">Subway Surfers Video</div>
        <div style="font-size:0.65rem; color:#8b949e; margin-bottom:6px;">Add <code>assets/subway_surfers.mp4</code> for offline play</div>
        <a href="https://www.youtube.com/watch?v=eRXE8Aebp7s" target="_blank" rel="noopener noreferrer" class="fallback-play-btn">▶ Watch on YouTube</a>
      </div>
    `;
  }
}

// Error 153 & Embed Error Fallback Listener
window.addEventListener('message', (event) => {
  try {
    const data = typeof event.data === 'string' ? JSON.parse(event.data) : event.data;
    if (data && (data.event === 'onError' || (data.info && (data.info === 153 || data.info === 150 || data.info.errorCode === 153)))) {
      showAccessibilityFallback();
    }
  } catch (err) {}
});

// INITIALIZATION
document.addEventListener('DOMContentLoaded', () => {
  initThemeAndGraphics();
  initLayout();
  renderDataCoverage();
  loadHighScores();
  updateTopRecordUI();
  updateHomeUI();
  loadPersistedSettings();
  applyFiltersLive(false); // prepare dataset without auto-starting question
  updateSettingsVisibility();
});

function loadHighScores() {
  const endless = safeStorageGet('bristol_waterpolo_record_endless');
  const milestones = safeStorageGet('bristol_waterpolo_record_milestones');
  const daily = safeStorageGet('bristol_waterpolo_record_daily');
  // Legacy migration if exists
  const legacy = safeStorageGet('bristol_waterpolo_record');

  gameState.highScores.endless = endless ? parseInt(endless, 10) || 0 : (legacy ? parseInt(legacy, 10) || 0 : 0);
  gameState.highScores.milestones = milestones ? parseInt(milestones, 10) || 0 : 0;
  gameState.highScores.daily = daily ? parseInt(daily, 10) || 0 : 0;
}

function saveHighScoreForActiveMode(score) {
  const mode = gameState.gameMode;
  if (score > gameState.highScores[mode]) {
    gameState.highScores[mode] = score;
    safeStorageSet(`bristol_waterpolo_record_${mode}`, score);
    return true;
  }
  return false;
}

function getDailyDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getDailyFirstAttemptScore(dateStr, category) {
  const cat = category || gameState.dailyCategory || 'mixed';
  const dStr = dateStr || getDailyDateStr();
  const firstScore = safeStorageGet(`bristol_daily_first_score_${dStr}_${cat}`);
  if (firstScore !== null && firstScore !== undefined) {
    return parseInt(firstScore, 10);
  }
  // Fallback to existing daily score key if already recorded
  const legacyScore = safeStorageGet(`bristol_daily_score_${dStr}_${cat}`);
  if (legacyScore !== null && legacyScore !== undefined) {
    return parseInt(legacyScore, 10);
  }
  return null;
}

function getDailyAttemptsCount(dateStr, category) {
  const cat = category || gameState.dailyCategory || 'mixed';
  const dStr = dateStr || getDailyDateStr();
  const attempts = safeStorageGet(`bristol_daily_attempts_${dStr}_${cat}`);
  if (attempts !== null && attempts !== undefined) {
    return parseInt(attempts, 10);
  }
  return getDailyFirstAttemptScore(dStr, cat) !== null ? 1 : 0;
}

function createSeededRNG(seed) {
  let s = Math.abs(seed) % 2147483647;
  if (s <= 0) s += 2147483646;
  return function() {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function getDailySeed(dateStr) {
  let hash = 0;
  for (let i = 0; i < dateStr.length; i++) {
    hash = ((hash << 5) - hash) + dateStr.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash) || 12345;
}

function seededShuffle(arr, rng) {
  if (!rng) rng = Math.random;
  const result = [...arr];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function getDailyDayIndex(dateStr) {
  const parts = dateStr.split('-').map(Number);
  const utcDate = Date.UTC(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
  return Math.floor(utcDate / (1000 * 60 * 60 * 24));
}

function setDailyCategory(cat) {
  gameState.dailyCategory = cat;
  safeStorageSet('bristol_daily_category', cat);
  updateHomeUI();
  updateTopRecordUI();
}

function updateTopRecordUI() {
  const mode = gameState.gameMode;
  const el = document.getElementById('topRecord');
  const label = document.getElementById('recordModeLabel');

  if (mode === 'daily') {
    const cat = gameState.dailyCategory || 'mixed';
    const firstScore = getDailyFirstAttemptScore(getDailyDateStr(), cat);
    if (el) el.textContent = (firstScore !== null) ? `${firstScore}/500` : `—/500`;
    if (label) label.textContent = "Today's Attempt";
    return;
  }
  if (mode === 'guess') {
    if (el) el.textContent = getGuessStreak(gameState.dailyCategory || 'mixed').streak || 0;
    if (label) label.textContent = 'Guess Streak';
    return;
  }
  if (mode === 'grid') {
    const sum = (typeof getTodayGridAttemptSummary === 'function')
      ? getTodayGridAttemptSummary(gameState.dailyCategory || 'mixed')
      : { label: '—' };
    if (el) el.textContent = sum.label;
    if (label) label.textContent = "Today's Attempt";
    return;
  }
  if (mode === 'blitz') {
    if (el) el.textContent = getBlitzPersonalBest();
    if (label) label.textContent = 'Best (Blitz)';
    return;
  }
  if (mode === 'challenge') {
    if (el) el.textContent = `${getChallengePersonalBest()}/1000`;
    if (label) label.textContent = 'Best (Man Up)';
    return;
  }

  const currentRecord = gameState.highScores.milestones || 0;
  if (el) el.textContent = currentRecord;
  if (label) label.textContent = 'Best (Endless)';
}

function setHomeGroup(group) {
  const dailyModes = ['daily', 'guess', 'grid'];
  const normalModes = ['milestones', 'blitz', 'challenge'];
  if (group === 'daily_games') {
    if (!dailyModes.includes(gameState.gameMode)) {
      gameState.gameMode = gameState.lastDailyMode || 'daily';
    }
  } else {
    if (!normalModes.includes(gameState.gameMode)) {
      gameState.gameMode = gameState.lastNormalMode || 'milestones';
    }
  }
  updateTopRecordUI();
  updateHomeUI();
}

function updateHomeUI() {
  const dailyModes = ['daily', 'guess', 'grid'];
  const normalModes = ['milestones', 'blitz', 'challenge'];
  if (!dailyModes.includes(gameState.gameMode) && !normalModes.includes(gameState.gameMode)) {
    gameState.gameMode = 'milestones';
  }
  const mode = gameState.gameMode;
  const isDailyGroup = dailyModes.includes(mode);
  if (isDailyGroup) gameState.lastDailyMode = mode;
  else gameState.lastNormalMode = mode;

  const groupRadio = document.querySelector(`input[name="homeGroup"][value="${isDailyGroup ? 'daily_games' : 'modes'}"]`);
  if (groupRadio) groupRadio.checked = true;

  const modeRadio = document.querySelector(`input[name="gameMode"][value="${mode}"]`);
  if (modeRadio) modeRadio.checked = true;

  const diffRadio = document.querySelector(`input[name="difficulty"][value="${gameState.difficulty}"]`);
  if (diffRadio) diffRadio.checked = true;

  const catRadio = document.querySelector(`input[name="dailyCategory"][value="${gameState.dailyCategory || 'mixed'}"]`);
  if (catRadio) catRadio.checked = true;

  const modesRow = document.getElementById('homeModesRow');
  const dailyGamesRow = document.getElementById('homeDailyGamesRow');
  const diffRow = document.getElementById('homeDifficultyRow');
  const catRow = document.getElementById('homeDailyCategoryRow');
  const diffDiv = document.getElementById('homeDifficultyDivider');

  if (modesRow) modesRow.style.display = isDailyGroup ? 'none' : 'flex';
  if (dailyGamesRow) dailyGamesRow.style.display = isDailyGroup ? 'flex' : 'none';

  // Row 3: Difficulty for all 3 Modes (Endless, Blitz, Man Up), Category for all 3 Daily Games
  if (isDailyGroup) {
    if (diffRow) { diffRow.style.display = 'none'; diffRow.style.visibility = 'visible'; }
    if (catRow) catRow.style.display = 'flex';
    if (diffDiv) diffDiv.style.visibility = 'visible';
  } else {
    if (catRow) catRow.style.display = 'none';
    if (diffRow) {
      diffRow.style.display = 'flex';
      diffRow.style.visibility = 'visible';
      diffRow.style.pointerEvents = 'auto';
    }
    if (diffDiv) diffDiv.style.visibility = 'visible';
  }

  const recordVal = document.getElementById('homeRecordVal');
  if (recordVal) {
    if (mode === 'guess') {
      recordVal.textContent = guessStatusText();
    } else if (mode === 'grid') {
      const sum = (typeof getTodayGridAttemptSummary === 'function')
        ? getTodayGridAttemptSummary(gameState.dailyCategory || 'mixed')
        : { played: false, done: false, label: '—' };
      recordVal.textContent = sum.done ? `${sum.label} (Completed)` : (sum.played ? `${sum.label} (In Progress)` : 'No attempts yet');
    } else if (mode === 'daily') {
      const cat = gameState.dailyCategory || 'mixed';
      const firstScore = getDailyFirstAttemptScore(getDailyDateStr(), cat);
      const attempts = getDailyAttemptsCount(getDailyDateStr(), cat);
      if (firstScore !== null) {
        recordVal.textContent = `${firstScore}/500 (1st Attempt${attempts > 1 ? ` • Replayed ${attempts - 1}x` : ''})`;
      } else {
        recordVal.textContent = `No attempts yet`;
      }
    } else if (mode === 'blitz') {
      recordVal.textContent = `${getBlitzPersonalBest()} streak`;
    } else if (mode === 'challenge') {
      recordVal.textContent = `${getChallengePersonalBest()}/1000`;
    } else {
      recordVal.textContent = gameState.highScores.milestones || 0;
    }
  }

  const scopeVal = document.getElementById('homeScopeVal');
  if (scopeVal) {
    if (mode === 'guess') {
      const cat = gameState.dailyCategory || 'mixed';
      scopeVal.textContent = `Guess the Player • ${cat === 'mens' ? 'Open Squads' : (cat === 'womens' ? "Women's Squads" : 'All Squads')}`;
    } else if (mode === 'grid') {
      const cat = gameState.dailyCategory || 'mixed';
      scopeVal.textContent = `The Grid • ${cat === 'mens' ? 'Open Squads' : (cat === 'womens' ? "Women's Squads" : 'All Squads')}`;
    } else if (mode === 'daily') {
      const cat = gameState.dailyCategory || 'mixed';
      const catName = cat === 'mens' ? "Men's Squads" : (cat === 'womens' ? "Women's Squads" : "All Squads (Mixed)");
      scopeVal.textContent = `Daily Quiz • ${catName}`;
    } else if (mode === 'blitz') {
      const seasonScopeLabel = formatBlitzSeasonScope(gameState.activeSeasons);
      const squadScopeLabel = formatSquadScopeSummary(gameState.activeTeams);
      scopeVal.textContent = `Blitz • ${seasonScopeLabel} • ${squadScopeLabel}`;
    } else if (mode === 'challenge') {
      scopeVal.textContent = 'Set Questions Multiplayer • 6-Digit Code';
    } else {
      const earliest = getEarliestSeasonLabel(gameState.activeSeasons);
      const squadCount = gameState.activeTeams.length === 4 ? 'All Squads' : `${gameState.activeTeams.length} Squads`;
      scopeVal.textContent = `Since ${earliest} • ${squadCount}`;
    }
  }

  const homeSubActions = document.querySelector('.home-sub-actions');
  if (homeSubActions) {
    homeSubActions.style.visibility = isDailyGroup ? 'hidden' : 'visible';
    homeSubActions.style.pointerEvents = isDailyGroup ? 'none' : 'auto';
  }

  const startBtn = document.querySelector('.home-start-btn') || document.querySelector('#homeScreen .primary-btn') || document.getElementById('pressToStartBtn');
  if (startBtn) {
    startBtn.textContent = 'Press to Start';
  }
  updateSettingsVisibility();
}

// NAVIGATION: HOME <-> GAMEPLAY
function updateSettingsVisibility() {
  const sBtn = document.getElementById('settingsToggleBtn');
  const homeScreen = document.getElementById('homeScreen');
  const summaryPanel = document.getElementById('summaryPanel');
  const settingsModal = document.getElementById('settingsModal');

  const isHome = homeScreen && homeScreen.style.display !== 'none';
  const isSummary = summaryPanel && summaryPanel.style.display !== 'none';

  const isDailyActive = (gameState.gameMode === 'daily' || gameState.gameMode === 'guess' || gameState.gameMode === 'grid');
  if (settingsModal) {
    settingsModal.classList.toggle('daily-settings-mode', isDailyActive);
  }
  if (sBtn) {
    const show = isHome || isSummary;
    sBtn.style.display = 'inline-flex';
    sBtn.style.visibility = show ? 'visible' : 'hidden';
    sBtn.style.pointerEvents = show ? 'auto' : 'none';
  }
  const sumSettingsBtn = document.getElementById('summarySettingsBtn');
  if (sumSettingsBtn) {
    sumSettingsBtn.style.display = isDailyActive ? 'none' : '';
  }
  document.body.classList.toggle('in-gameplay', !isHome);
}

function startGame() {
  if (gameState.gameMode === 'blitz') {
    const isValid = applyFiltersLive(false);
    if (!isValid) {
      const homeError = document.getElementById('homeSelectionError');
      if (homeError) homeError.style.display = 'block';
      return;
    }
    const modal = document.getElementById('settingsModal');
    if (modal) modal.style.display = 'none';
    startBlitzMode();
    return;
  }
  if (gameState.gameMode === 'challenge') {
    openChallengeModal();
    return;
  }
  if (gameState.gameMode === 'grid') {
    const modal = document.getElementById('settingsModal');
    if (modal) modal.style.display = 'none';
    if (typeof startGridMode === 'function') startGridMode(null, false);
    return;
  }
  if (gameState.gameMode === 'guess') {
    const modal = document.getElementById('settingsModal');
    if (modal) modal.style.display = 'none';
    startGuessGame(false);
    return;
  }
  if (gameState.gameMode === 'daily') {
    const modal = document.getElementById('settingsModal');
    if (modal) modal.style.display = 'none';
    const homeError = document.getElementById('homeSelectionError');
    if (homeError) homeError.style.display = 'none';
    document.getElementById('homeScreen').style.display = 'none';
    document.getElementById('gameplayContainer').style.display = 'flex';
    startDailyQuiz();
    updateSettingsVisibility();
    return;
  }

  const isValid = applyFiltersLive(false);
  if (!isValid) {
    const homeError = document.getElementById('homeSelectionError');
    if (homeError) homeError.style.display = 'block';
    return;
  }

  const modal = document.getElementById('settingsModal');
  if (modal) modal.style.display = 'none';

  document.getElementById('homeScreen').style.display = 'none';
  document.getElementById('gameplayContainer').style.display = 'flex';
  restartGame();
  updateSettingsVisibility();
}

function returnToHome() {
  if (typeof stopBlitzTimer === 'function') stopBlitzTimer();
  if (typeof blitzState !== 'undefined') blitzState = null;
  if (gameState.dailyTimerInterval) {
    clearInterval(gameState.dailyTimerInterval);
    gameState.dailyTimerInterval = null;
  }
  if (typeof closeGridOverlays === 'function') closeGridOverlays();
  ['settingsModal', 'playerLookupModal', 'leaderboardModal', 'challengeModal', 'missingDataModal'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.style.display = 'none';
  });
  const summaryPanel = document.getElementById('summaryPanel');
  if (summaryPanel) {
    summaryPanel.classList.remove('endless-summary', 'challenge-summary');
    summaryPanel.style.display = 'none';
  }
  document.getElementById('gameplayContainer').style.display = 'none';
  const guessScreen = document.getElementById('guessScreen');
  if (guessScreen) guessScreen.style.display = 'none';
  const blitzScreen = document.getElementById('blitzScreen');
  if (blitzScreen) blitzScreen.style.display = 'none';
  const gridScreen = document.getElementById('gridScreen');
  if (gridScreen) gridScreen.style.display = 'none';
  if (gameState.gameMode === 'endless') {
    gameState.gameMode = 'milestones';
  }
  document.getElementById('homeScreen').style.display = 'flex';
  updateTopRecordUI();
  updateHomeUI();
  updateSettingsVisibility();
}

// SETTINGS MODAL TOGGLE
function toggleSettingsModal() {
  const homeScreen = document.getElementById('homeScreen');
  const summaryPanel = document.getElementById('summaryPanel');
  const isHome = homeScreen && homeScreen.style.display !== 'none';
  const isSummary = summaryPanel && summaryPanel.style.display !== 'none';

  const modal = document.getElementById('settingsModal');
  if (!modal) return;

  // Settings should only be accessible on start page or fail page
  if (!isHome && !isSummary) {
    modal.style.display = 'none';
    return;
  }

  const isHidden = (modal.style.display === 'none' || modal.style.display === '');
  if (isHidden) {
    const isDailyActive = (gameState.gameMode === 'daily' || gameState.gameMode === 'guess' || gameState.gameMode === 'grid');
    modal.classList.toggle('daily-settings-mode', isDailyActive);
    modal.style.display = 'flex';
  } else {
    modal.style.display = 'none';
  }
}

function toggleQtypesExpand() {
  const qtypesArea = document.getElementById('qtypesExpandableArea');
  const qtypesBtn = document.getElementById('qtypesToggleBtn');
  if (!qtypesArea) return;

  const isHidden = (qtypesArea.style.display === 'none' || getComputedStyle(qtypesArea).display === 'none');
  if (isHidden) {
    qtypesArea.style.display = 'flex';
    if (qtypesBtn) qtypesBtn.textContent = 'Collapse';
  } else {
    qtypesArea.style.display = 'none';
    if (qtypesBtn) qtypesBtn.textContent = 'Expand';
  }
}

function closeModalOnOverlay(e) {
  if (e.target.id === 'settingsModal') {
    toggleSettingsModal();
  }
}

// MISSING DATA & AUDIT MODAL TOGGLE
function toggleMissingDataModal() {
  const modal = document.getElementById('missingDataModal');
  if (!modal) return;
  const isHidden = (modal.style.display === 'none' || modal.style.display === '');
  modal.style.display = isHidden ? 'flex' : 'none';
}

function closeMissingDataOnOverlay(e) {
  if (e.target.id === 'missingDataModal') {
    toggleMissingDataModal();
  }
}

function toggleAll(name, check) {
  const boxes = document.querySelectorAll(`input[name="${name}"]`);
  boxes.forEach(b => {
    // "Select All" on question types should never select the hard/expert topics (e.g. slider and score builder)
    if (check && name === 'qtype') {
      const isHard = b.value === 'precision_slider' || b.value === 'score_builder' || !!b.closest('.expert-topics-card');
      if (isHard) return;
    }
    b.checked = check;
  });
  applyFiltersLive(false);
}

function changeGameModeLive() {
  const modeEl = document.querySelector('input[name="gameMode"]:checked');
  if (modeEl) {
    gameState.gameMode = modeEl.value;
    updateTopRecordUI();
    updateHomeUI();
  }
}

// --------------------------------------------------------------------------
// DATA AGGREGATION ENGINE (100% SOURCED FROM SEASONS_DATA)
// --------------------------------------------------------------------------

function getEarliestSeasonLabel(seasons) {
  return [...seasons].sort()[0] || '';
}

function applyFiltersLive(autoLoad = true) {
  const seasons = Array.from(document.querySelectorAll('input[name="season"]:checked')).map(cb => cb.value);
  const teams = Array.from(document.querySelectorAll('input[name="team"]:checked')).map(cb => cb.value);
  const diffEl = document.querySelector('input[name="difficulty"]:checked');
  const difficulty = diffEl ? diffEl.value : 'easy';
  const qtypes = Array.from(document.querySelectorAll('input[name="qtype"]:checked')).map(cb => cb.value);

  const errors = [];
  if (seasons.length === 0) errors.push('at least one season');
  if (teams.length === 0) errors.push('at least one squad');
  if (qtypes.length === 0) errors.push('at least one question type');

  const settingsError = document.getElementById('settingsSelectionError');
  const homeError = document.getElementById('homeSelectionError');
  const startBtn = document.getElementById('pressToStartBtn');

  if (errors.length > 0) {
    const errorMsg = `Selection Required: Please select ${errors.join(', ')}.`;
    if (settingsError) {
      settingsError.textContent = errorMsg;
      settingsError.style.display = 'block';
    }
    if (homeError) {
      homeError.textContent = errorMsg;
      homeError.style.display = 'block';
    }
    if (startBtn) {
      startBtn.disabled = true;
      startBtn.style.opacity = '0.5';
      startBtn.style.cursor = 'not-allowed';
    }
    return false;
  }

  // Clear errors when valid
  if (settingsError) settingsError.style.display = 'none';
  if (homeError) homeError.style.display = 'none';
  if (startBtn) {
    startBtn.disabled = false;
    startBtn.style.opacity = '1';
    startBtn.style.cursor = 'pointer';
  }

  gameState.activeSeasons = seasons;
  gameState.activeTeams = teams;
  gameState.difficulty = difficulty;
  gameState.allowedQTypes = qtypes;

  const showTeamsEl = document.getElementById('statlineShowTeams');
  gameState.statlineShowTeams = showTeamsEl ? showTeamsEl.checked : true;

  const { playerList, teamList } = buildDataset(seasons, teams);
  gameState.filteredPlayers = playerList;
  gameState.filteredTeams = teamList;

  const earliest = getEarliestSeasonLabel(seasons);
  const squadLabel = teams.length === 4 ? 'All Squads' : `${teams.length} Squads`;
  const subtag = document.getElementById('hudConjunction');
  if (subtag) subtag.textContent = `Since ${earliest} • ${squadLabel}`;

  savePersistedSettings({ seasons, teams, difficulty, qtypes, statlineShowTeams: gameState.statlineShowTeams });
  updateHomeUI();

  if (autoLoad && document.getElementById('gameplayContainer').style.display !== 'none') {
    if (!gameState.currentQuestion || gameState.isAnswered) {
      loadQuestion();
    }
  }
  return true;
}

const SETTINGS_STORAGE_KEY = 'bristol_quiz_settings_v1';

function savePersistedSettings(payload) {
  try {
    safeStorageSet(SETTINGS_STORAGE_KEY, JSON.stringify(payload));
  } catch (e) {}
}

function loadPersistedSettings() {
  try {
    const raw = safeStorageGet(SETTINGS_STORAGE_KEY);
    if (!raw) return;
    const saved = JSON.parse(raw);
    if (!saved || typeof saved !== 'object') return;

    if (typeof saved.difficulty === 'string') {
      const radio = document.querySelector(`input[name="difficulty"][value="${saved.difficulty}"]`);
      if (radio) radio.checked = true;
    }
    if (Array.isArray(saved.seasons) && saved.seasons.length > 0) {
      const set = new Set(saved.seasons);
      document.querySelectorAll('input[name="season"]').forEach(cb => {
        cb.checked = set.has(cb.value);
      });
    }
    if (Array.isArray(saved.teams) && saved.teams.length > 0) {
      const set = new Set(saved.teams);
      document.querySelectorAll('input[name="team"]').forEach(cb => {
        cb.checked = set.has(cb.value);
      });
    }
    if (Array.isArray(saved.qtypes) && saved.qtypes.length > 0) {
      const set = new Set(saved.qtypes);
      document.querySelectorAll('input[name="qtype"]').forEach(cb => {
        cb.checked = set.has(cb.value);
      });
    }
    if (typeof saved.statlineShowTeams === 'boolean') {
      const showTeamsEl = document.getElementById('statlineShowTeams');
      if (showTeamsEl) showTeamsEl.checked = saved.statlineShowTeams;
    }
  } catch (e) {}
}

function resetSettingsToDefaults() {
  try { localStorage.removeItem(SETTINGS_STORAGE_KEY); } catch (e) {}

  const easyRadio = document.querySelector('input[name="difficulty"][value="easy"]');
  if (easyRadio) easyRadio.checked = true;

  document.querySelectorAll('input[name="season"]').forEach(cb => {
    cb.checked = !isNonBucsSeason(cb.value);
  });
  document.querySelectorAll('input[name="team"]').forEach(cb => {
    cb.checked = true;
  });
  document.querySelectorAll('input[name="qtype"]').forEach(cb => {
    const isHard = cb.value === 'precision_slider' || cb.value === 'score_builder' || !!cb.closest('.expert-topics-card');
    cb.checked = !isHard;
  });
  const showTeamsEl = document.getElementById('statlineShowTeams');
  if (showTeamsEl) showTeamsEl.checked = true;

  applyFiltersLive(false);
}

function standardizeSquad(teamName) {
  if (!teamName) return '';
  const t = teamName.toLowerCase();
  // Female / Women squads MUST be checked before Open/Men because "women's" contains "men's"
  if (t.includes('female 1') || t.includes("women's 1")) return "Women's 1";
  if (t.includes('female 2') || t.includes("women's 2")) return "Women's 2";
  if (t.includes('open 1') || (t.includes("men's 1") && !t.includes("women's 1"))) return "Open 1";
  if (t.includes('open 2') || (t.includes("men's 2") && !t.includes("women's 2"))) return "Open 2";
  return teamName;
}

function squadMatchesActive(teamName, activeSquads = gameState.activeTeams) {
  if (!teamName) return false;
  const t = teamName.toLowerCase();
  const isW1 = t.includes('female 1') || t.includes("women's 1");
  const isW2 = t.includes('female 2') || t.includes("women's 2");
  const isO1 = t.includes('open 1') || (t.includes("men's 1") && !isW1);
  const isO2 = t.includes('open 2') || (t.includes("men's 2") && !isW2);

  if (activeSquads.includes('Female 1') && isW1) return true;
  if (activeSquads.includes('Female 2') && isW2) return true;
  if (activeSquads.includes('Open 1') && isO1) return true;
  if (activeSquads.includes('Open 2') && isO2) return true;
  return false;
}

function getSquadGender(teamName) {
  const std = standardizeSquad(teamName);
  if (std === "Women's 1" || std === "Women's 2") return 'Female';
  return 'Open';
}

// '2025/26' -> '2025-26' for every season in the data.
const seasonKeyMap = {};
if (typeof SEASONS_DATA !== 'undefined') {
  Object.keys(SEASONS_DATA).forEach(k => { seasonKeyMap[SEASONS_DATA[k].season] = k; });
}

// --------------------------------------------------------------------------
// SHARED HELPERS: seasons, squads, scope labels, difficulty
// --------------------------------------------------------------------------
const SQUAD_DATA_KEY = { 'Open 1': 'Open 1', 'Open 2': 'Open 2', "Women's 1": 'Female 1', "Women's 2": 'Female 2' };
const SQUAD_LABEL = {
  'Open 1': 'Open 1s', 'Open 2': 'Open 2s', 'Female 1': "Women's 1s", 'Female 2': "Women's 2s",
  "Women's 1": "Women's 1s", "Women's 2": "Women's 2s"
};
function isNonBucsSeason(seasonName) {
  const k = seasonKeyMap[seasonName] || seasonName;
  return Boolean(typeof SEASONS_DATA !== 'undefined' && SEASONS_DATA[k] && SEASONS_DATA[k].nonBucs);
}
function sortSeasonsNewestFirst(seasons) {
  return [...seasons].sort((a, b) => {
    const na = isNonBucsSeason(a) ? 1 : 0;
    const nb = isNonBucsSeason(b) ? 1 : 0;
    if (na !== nb) return na - nb;
    return b.localeCompare(a);
  });
}
// Newest first, e.g. ['2026/27', '2025/26', ...], with non-BUCS seasons (e.g. EUSA 2023) at the end.
const ALL_SEASONS = (typeof SEASONS_DATA !== 'undefined')
  ? sortSeasonsNewestFirst(Object.keys(SEASONS_DATA).map(k => SEASONS_DATA[k].season)) : [];
// Seasons where BUCS Play has scorers for at least one Bristol team (goal questions only use these).
const GOAL_SEASONS = ALL_SEASONS.filter(s => SEASONS_DATA[seasonKeyMap[s]] && SEASONS_DATA[seasonKeyMap[s]].goalsRecorded);
const BUCS_GOAL_SEASONS = GOAL_SEASONS.filter(s => !isNonBucsSeason(s));

function squadShort(teamOrSquad) {
  const std = standardizeSquad(teamOrSquad);
  return SQUAD_LABEL[std] || SQUAD_LABEL[SQUAD_DATA_KEY[std]] || std;
}

function seasonFromShort(s) {          // '25-26' -> '2025/26'
  return /^\d{2}-\d{2}$/.test(s) ? `20${s.slice(0, 2)}/${s.slice(3)}` : s;
}

function seasonRangeLabel(seasons) {
  const bucs = seasons.filter(s => !isNonBucsSeason(s)).sort();
  const extra = seasons.filter(s => isNonBucsSeason(s)).sort();
  if (bucs.length === 0 && extra.length === 0) return 'no seasons selected';
  const bucsLabel = bucs.length === 0 ? '' : (bucs.length === 1 ? `${bucs[0]} only` : `${bucs[0]} to ${bucs[bucs.length - 1]}`);
  if (extra.length === 0) return bucsLabel;
  if (bucs.length === 0) return extra.length === 1 ? `${extra[0]} only` : extra.join(' & ');
  return `${bucsLabel} + ${extra.join(', ')}`;
}

function activeGoalSeasons() {
  return gameState.activeSeasons.filter(s => {
    const d = SEASONS_DATA[seasonKeyMap[s]];
    return d && d.teams.some(t => t.scorersRecorded && squadMatchesActive(t.name));
  });
}

// "Open 1s & 2s" / "Women's 1s" etc. for the squads currently in play for one gender.
function squadsLabel(gender) {
  const mine = gameState.activeTeams.filter(t => gender === 'Female' ? t.startsWith('Female') : t.startsWith('Open'));
  if (mine.length === 1) return SQUAD_LABEL[mine[0]];
  return gender === 'Female' ? "Women's 1s & 2s" : 'Open 1s & 2s';
}

// Seasons in play where BUCS Play has scorers for a selected team of this gender.
function goalSeasonsFor(gender) {
  return gameState.activeSeasons.filter(s => {
    const d = SEASONS_DATA[seasonKeyMap[s]];
    return d && d.teams.some(t => t.gender === gender && t.scorersRecorded && squadMatchesActive(t.name));
  });
}

// Easy and medium questions stick to recent seasons (see recentSeasonsForLevel).
function levelSeasons(list) {
  const recent = recentSeasonsForLevel();
  const kept = list.filter(s => recent.includes(s));
  return kept.length ? kept : list;
}

// Context line for player questions: career stats across all seasons, filtered to players from selected seasons.
function scopeText(gender, goals) {
  const seasons = goals ? goalSeasonsFor(gender) : gameState.activeSeasons;
  const allSelected = ALL_SEASONS.length > 0 && ALL_SEASONS.every(s => seasons.includes(s));
  if (allSelected) return `${squadsLabel(gender)} · All-time career stats`;
  return `${squadsLabel(gender)} · Career stats (players from ${seasonRangeLabel(seasons)})`;
}

function oppShort(opponent) {
  return (opponent || 'Opponent')
    .replace(/\s+(Men's|Women's|Open|Female)\s+1$/i, '')
    .replace(/\s+(Men's|Women's|Open|Female)\s+(\d)$/i, ' $2s');
}

function formatFixtureDate(d) {
  if (!d) return '';
  const dt = new Date(d + 'T12:00:00');
  return dt.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Matches for the squads and seasons currently in play.
function activeMatches(requireScorers) {
  if (typeof MATCH_STATS === 'undefined' || !MATCH_STATS.matches) return [];
  return MATCH_STATS.matches.filter(m =>
    squadMatchesActive(m.bristolTeam) &&
    gameState.activeSeasons.includes(seasonFromShort(m.season)) &&
    (!requireScorers || m.scorersRecorded));
}

// Recent seasons are easier to remember: easy questions stick to the last two seasons in play,
// medium to the last three, hard to everything.
function recentSeasonsForLevel() {
  const sorted = sortSeasonsNewestFirst(gameState.activeSeasons);
  const lvl = getLevel();
  return lvl === 'easy' ? sorted.slice(0, 2) : (lvl === 'medium' ? sorted.slice(0, 3) : sorted);
}

function getLevel() {
  if (gameState.levelOverride) return gameState.levelOverride;
  const levels = ['easy', 'medium', 'hard'];
  let lvl = 0;
  if (gameState.difficulty === 'hard') lvl = 2;
  else if (gameState.difficulty === 'increasing') {
    const s = gameState.currentStreak;
    lvl = s < 4 ? 0 : (s < 9 ? 1 : 2);
  }
  // Milestones: the question guarding each extra life is one step harder.
  if (gameState.gameMode === 'milestones') {
    const ms = gameState.milestoneState;
    if (ms && ms.intervalProgress === ms.intervalLength - 1) lvl = Math.min(2, lvl + 1);
  }
  return levels[lvl];
}

// Is the gap between two answers right for the current level? Easy = clearly different, hard = close.
//   kind 'count': goals / appearances; 'rate': goals per game; 'small': single-match goals (1-12)
function gapFits(v1, v2, kind) {
  const hi = Math.max(v1, v2), lo = Math.min(v1, v2), d = hi - lo;
  if (d <= 0) return false;
  const lvl = getLevel();
  if (kind === 'rate') {
    return lvl === 'easy' ? d >= 0.8 : (lvl === 'medium' ? d >= 0.3 && d < 0.8 : d < 0.3);
  }
  if (kind === 'small') {
    return lvl === 'easy' ? d >= 3 : (lvl === 'medium' ? d === 2 : d === 1);
  }
  const rel = lo > 0 ? d / lo : 99;
  if (lvl === 'easy') return d >= 4 && rel >= 0.6;
  if (lvl === 'medium') return d >= 2 && rel >= 0.2 && !(d >= 4 && rel >= 0.6);
  return d <= 3 || rel < 0.2;
}

// Pick two candidates whose values differ by the right amount for the level (falls back to any
// two different values so the game never stalls).
function pickPair(cands, valFn, opts) {
  const rng = opts.rng || Math.random;
  const list = seededShuffle(cands, rng);
  let fallback = null;
  for (let i = 0; i < list.length - 1; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i], b = list[j];
      if (opts.sameGroup && !opts.sameGroup(a, b)) continue;
      const v1 = valFn(a), v2 = valFn(b);
      if (v1 === v2) continue;
      if (opts.sig && !opts.isDaily && gameState.recentQuestionSignatures.includes(opts.sig(a, b))) continue;
      if (gapFits(v1, v2, opts.kind)) return [a, b];
      if (!fallback) fallback = [a, b];
    }
  }
  return fallback;
}

// Players people are likely to know: easy questions use regulars from the last three seasons,
// medium anyone with 4+ appearances, hard anyone.
function familiarPool(players) {
  const lvl = getLevel();
  const minApps = lvl === 'easy' ? 8 : (lvl === 'medium' ? 4 : 2);
  const recent = [...gameState.activeSeasons].sort().reverse().slice(0, 3);
  let pool = players.filter(p => (p.appearances || 0) >= minApps);
  if (lvl === 'easy') pool = pool.filter(p => (p.seasons || []).some(s => recent.includes(s)));
  return pool.length >= 4 ? pool : players;
}

// --------------------------------------------------------------------------
// LAYOUT: laptop vs phone. "Auto" picks phone on touch screens or narrow windows.
// --------------------------------------------------------------------------
function detectMobileLayout() {
  return (window.matchMedia && window.matchMedia('(pointer: coarse)').matches) || window.innerWidth < 700;
}

function applyLayoutClass() {
  const mode = gameState.layoutMode || 'auto';
  const mobile = mode === 'mobile' || (mode === 'auto' && detectMobileLayout());
  const changed = gameState.isMobileLayout !== mobile;
  gameState.isMobileLayout = mobile;
  document.body.classList.toggle('layout-mobile', mobile);
  document.body.classList.toggle('layout-desktop', !mobile);
  // Re-draw an unanswered sorting question so it uses the right controls.
  const q = gameState.currentQuestion;
  const arena = document.getElementById('interactionArena');
  if (changed && q && !gameState.isAnswered && arena && arena.childElementCount && q.type === 'squad_sorting') {
    arena.innerHTML = '';
    renderSquadSorting(q, arena);
  }
}

function setLayoutMode(mode, save = true) {
  gameState.layoutMode = ['auto', 'desktop', 'mobile'].includes(mode) ? mode : 'auto';
  if (save) { try { localStorage.setItem('bristol_layout', gameState.layoutMode); } catch (e) {} }
  const radio = document.querySelector(`input[name="layoutMode"][value="${gameState.layoutMode}"]`);
  if (radio) radio.checked = true;
  applyLayoutClass();
}

function initLayout() {
  let saved = 'auto';
  try { saved = localStorage.getItem('bristol_layout') || 'auto'; } catch (e) {}
  setLayoutMode(saved, false);
  window.addEventListener('resize', () => { if (gameState.layoutMode === 'auto') applyLayoutClass(); });
}

// Small message under the question without answering it (replaces alert() pop-ups).
function showArenaHint(msg) {
  let el = document.getElementById('arenaHint');
  if (!el) {
    el = document.createElement('div');
    el.id = 'arenaHint';
    el.className = 'arena-hint';
    const arena = document.getElementById('interactionArena');
    if (arena) arena.appendChild(el);
  }
  el.textContent = msg;
}

function renderOrderingTap(q, container) {
  orderTapState = [];
  const hint = document.createElement('div');
  hint.className = 'sorting-instruction-hint';
  hint.textContent = 'Tap the players in order, highest first. Tap again to undo.';
  container.appendChild(hint);
  const list = document.createElement('div');
  list.className = 'tap-rank-list';
  list.id = 'tapRankList';
  q.items.forEach(item => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tap-rank-item';
    btn.dataset.id = item.id;
    btn.innerHTML = `
      <span class="tap-rank-badge"></span>
      <span class="tap-rank-text"><span class="order-name">${item.name}</span><span class="order-team">${item.teams}</span></span>
      <span class="order-stat-val">${item.displayVal}</span>
    `;
    btn.onclick = () => handleRankTap(item.id, q);
    list.appendChild(btn);
  });
  container.appendChild(list);
}

function handleRankTap(id, q) {
  if (gameState.isAnswered) return;
  const at = orderTapState.indexOf(id);
  if (at >= 0) orderTapState.splice(at, 1);
  else orderTapState.push(id);
  // The last one left is obviously last.
  if (orderTapState.length === q.items.length - 1) {
    const rest = q.items.find(it => !orderTapState.includes(it.id));
    if (rest) orderTapState.push(rest.id);
  }
  document.querySelectorAll('.tap-rank-item').forEach(el => {
    const r = orderTapState.indexOf(el.dataset.id);
    el.classList.toggle('ranked', r >= 0);
    el.querySelector('.tap-rank-badge').textContent = r >= 0 ? String(r + 1) : '';
  });
  const hint = document.getElementById('arenaHint');
  if (hint) hint.textContent = '';
}

// Data panel: coverage and gaps come from the build, so they stay accurate after each data refresh.
function renderDataCoverage() {
  if (typeof DATA_META === 'undefined') return;
  const el = document.getElementById('dataGapsList');
  if (el) {
    const bySeason = {};
    DATA_META.gaps.forEach(g => { (bySeason[g.season] = bySeason[g.season] || []).push(g); });
    el.innerHTML = Object.keys(bySeason).sort().reverse().map(s => `
      <div class="concise-season-group">
        <div class="concise-season-title">${s}</div>
        <ul class="concise-audit-list">${bySeason[s].map(g => `<li><strong>${g.team} vs ${g.opponent} (${g.date}${g.score ? ', ' + g.score : ''}):</strong> ${g.note}</li>`).join('')}</ul>
      </div>`).join('');
  }
  const cov = document.getElementById('dataCoverageList');
  if (cov) {
    const seasons = [...new Set(DATA_META.coverage.map(c => c.season))].sort().reverse();
    cov.innerHTML = seasons.map(s => {
      const rows = DATA_META.coverage.filter(c => c.season === s);
      return `<li><strong>${s}:</strong> ${rows.map(c => `${squadShort(c.team)} ${c.played} played${c.scorersRecorded ? '' : ' (no scorers)'}`).join(' · ')}</li>`;
    }).join('');
  }
  const stamp = document.getElementById('dataStamp');
  if (stamp && DATA_META.scrapedAt) stamp.textContent = `BUCS Play data pulled ${DATA_META.scrapedAt.slice(0, 10)}.`;
  const corr = document.getElementById('dataCorrectionsList');
  if (corr) corr.innerHTML = DATA_META.corrections.map(c => `<li>${c}</li>`).join('') || '<li>None</li>';
}

function getTeamGamesInSeason(seasonName, squadName) {
  if (typeof SEASONS_DATA === 'undefined') return 0;
  const key = seasonKeyMap[seasonName] || seasonName;
  const sData = SEASONS_DATA[key];
  if (!sData || !sData.teams) return 0;

  if (squadName) {
    const std = standardizeSquad(squadName);
    const tm = sData.teams.find(t => standardizeSquad(t.name) === std);
    if (tm && tm.record) {
      return (tm.record.wins || 0) + (tm.record.draws || 0) + (tm.record.losses || 0);
    }
  }

  let maxGames = 0;
  sData.teams.forEach(t => {
    if (t.record) {
      const g = (t.record.wins || 0) + (t.record.draws || 0) + (t.record.losses || 0);
      if (g > maxGames) maxGames = g;
    }
  });
  return maxGames;
}

function buildDataset(selectedSeasons, selectedTeams) {
  function teamMatches(teamName) {
    return squadMatchesActive(teamName, selectedTeams);
  }

  const canonicalSquads = ['Open 1', 'Open 2', 'Female 1', 'Female 2'];
  const selectedSquadSet = new Set(
    (selectedTeams || [])
      .map(t => (canonicalSquads.includes(t) ? t : (SQUAD_DATA_KEY[standardizeSquad(t)] || t)))
      .filter(t => canonicalSquads.includes(t))
  );
  const selectedSeasonSet = new Set(selectedSeasons || []);

  // 1. Determine which players have >= 1 appearance in selectedSeasons for selectedTeams
  const eligiblePlayerKeys = new Set();
  selectedSeasons.forEach(sName => {
    const sKey = seasonKeyMap[sName];
    if (typeof SEASONS_DATA === 'undefined' || !SEASONS_DATA[sKey]) return;
    const seasonObj = SEASONS_DATA[sKey];
    (seasonObj.players || []).forEach(p => {
      const isFemale = /^(women|female)$/i.test(p.gender || '');
      const matchingSquads = [...new Set((p.teams || []).filter(teamMatches).map(standardizeSquad))]
        .filter(sq => isFemale ? sq.startsWith("Women's") : sq.startsWith('Open'));
      if (matchingSquads.length === 0) return;
      const keys = matchingSquads.map(sq => SQUAD_DATA_KEY[sq]);
      const apps = p.squadAppearances ? keys.reduce((a, k) => a + (p.squadAppearances[k] || 0), 0) : (p.appearances || 0);
      if (apps > 0) eligiblePlayerKeys.add(p.name.toLowerCase());
    });
  });

  // 2. Build exact per-squad W-D-L per player across ALL seasons (for full career stats)
  const wdlTotalMap = new Map();
  const wdlSeasonMap = new Map();
  const hasMatchStats = typeof MATCH_STATS !== 'undefined' && Array.isArray(MATCH_STATS.matches);
  if (hasMatchStats) {
    MATCH_STATS.matches.forEach(m => {
      const fullSeason = seasonFromShort(m.season);
      if (!selectedSquadSet.has(m.squad)) return;
      if (!Array.isArray(m.roster)) return;
      m.roster.forEach(rp => {
        if (!rp || !rp.name) return;
        const pKey = rp.name.toLowerCase();
        if (!eligiblePlayerKeys.has(pKey)) return;
        let tot = wdlTotalMap.get(pKey);
        if (!tot) {
          tot = { wins: 0, draws: 0, losses: 0 };
          wdlTotalMap.set(pKey, tot);
        }
        const sKey = `${pKey}|${fullSeason}`;
        let sRec = wdlSeasonMap.get(sKey);
        if (!sRec) {
          sRec = { wins: 0, draws: 0, losses: 0 };
          wdlSeasonMap.set(sKey, sRec);
        }
        if (m.result === 'W') { tot.wins += 1; sRec.wins += 1; }
        else if (m.result === 'D') { tot.draws += 1; sRec.draws += 1; }
        else if (m.result === 'L') { tot.losses += 1; sRec.losses += 1; }
      });
    });
  }

  const playerMap = new Map();
  const teamList = [];

  ALL_SEASONS.forEach(sName => {
    const sKey = seasonKeyMap[sName];
    if (typeof SEASONS_DATA === 'undefined' || !SEASONS_DATA[sKey]) return;
    const seasonObj = SEASONS_DATA[sKey];

    if (selectedSeasonSet.has(sName)) {
      seasonObj.teams.forEach(tm => {
        if (teamMatches(tm.name)) teamList.push({ season: sName, standardSquad: standardizeSquad(tm.name), ...tm });
      });
    }

    seasonObj.players.forEach(p => {
      const key = p.name.toLowerCase();
      if (!eligiblePlayerKeys.has(key)) return;
      const isFemale = /^(women|female)$/i.test(p.gender || '');
      const stdGender = isFemale ? 'Female' : 'Open';
      // Only count the squads that are selected, so a 1s-only game doesn't include 2s goals.
      const matchingSquads = [...new Set((p.teams || []).filter(teamMatches).map(standardizeSquad))]
        .filter(sq => isFemale ? sq.startsWith("Women's") : sq.startsWith('Open'));
      if (matchingSquads.length === 0) return;

      const keys = matchingSquads.map(sq => SQUAD_DATA_KEY[sq]);
      const sum = (obj, fallback) => (obj ? keys.reduce((a, k) => a + (obj[k] || 0), 0) : fallback);
      const apps = sum(p.squadAppearances, p.appearances);
      if (apps <= 0) return;
      const goals = sum(p.squadGoals, p.goals);
      const goalApps = sum(p.squadGoalApps, p.goalApps != null ? p.goalApps : p.appearances);

      const sWdl = hasMatchStats
        ? (wdlSeasonMap.get(`${key}|${sName}`) || { wins: 0, draws: 0, losses: 0 })
        : { wins: p.wins || 0, draws: p.draws || 0, losses: p.losses || 0 };

      let ex = playerMap.get(key);
      if (!ex) {
        ex = { name: p.name, gender: stdGender, seasons: [], teams: [], appearances: 0, goals: 0, goalApps: 0,
               wins: 0, draws: 0, losses: 0, squadGoals: {}, squadAppearances: {}, perSeason: {} };
        playerMap.set(key, ex);
      }
      if (!ex.seasons.includes(sName)) ex.seasons.push(sName);
      matchingSquads.forEach(t => { if (!ex.teams.includes(t)) ex.teams.push(t); });
      ex.appearances += apps;
      ex.goals += goals;
      ex.goalApps += goalApps;
      if (!hasMatchStats) {
        ex.wins += sWdl.wins;
        ex.draws += sWdl.draws;
        ex.losses += sWdl.losses;
      }

      const seasonSqGoals = {};
      const seasonSqApps = {};
      keys.forEach(sq => {
        if (p.squadGoals && p.squadGoals[sq] !== undefined) {
          ex.squadGoals[sq] = (ex.squadGoals[sq] || 0) + p.squadGoals[sq];
          seasonSqGoals[sq] = p.squadGoals[sq];
        }
        if (p.squadAppearances && p.squadAppearances[sq] !== undefined) {
          ex.squadAppearances[sq] = (ex.squadAppearances[sq] || 0) + p.squadAppearances[sq];
          seasonSqApps[sq] = p.squadAppearances[sq];
        }
      });

      ex.perSeason[sName] = {
        appearances: apps, goals: goals, goalApps: goalApps, wins: sWdl.wins, draws: sWdl.draws, losses: sWdl.losses,
        teams: matchingSquads, squadGoals: seasonSqGoals, squadAppearances: seasonSqApps
      };
    });
  });

  const playerList = Array.from(playerMap.values()).map(p => {
    const totWdl = hasMatchStats
      ? (wdlTotalMap.get(p.name.toLowerCase()) || { wins: 0, draws: 0, losses: 0 })
      : { wins: p.wins, draws: p.draws, losses: p.losses };
    return {
      ...p,
      wins: totWdl.wins,
      draws: totWdl.draws,
      losses: totWdl.losses,
      goalsPerAppearance: p.goalApps > 0 ? parseFloat((p.goals / p.goalApps).toFixed(3)) : 0,
      winRatio: p.appearances > 0 ? parseFloat((totWdl.wins / p.appearances).toFixed(3)) : 0
    };
  });

  return { playerList, teamList };
}

// --------------------------------------------------------------------------
// QUESTION DIFFICULTY TUNER & PROGRESSION
// --------------------------------------------------------------------------

// Kept for the group question: how far apart the two group totals should be.
function getDiffTolerance(statType) {
  const lvl = getLevel();
  if (statType === 'group_goals') return lvl === 'hard' ? 4 : (lvl === 'medium' ? 10 : 30);
  return 9999;
}

// --------------------------------------------------------------------------
// QUESTION GENERATORS (100% STATISTICALLY RIGOROUS & SPECIFIC)
// --------------------------------------------------------------------------

// 1. Dynamic Head-to-Head: Compare two players across selected scope
// 1. Player comparison: goals, appearances or goals per game for two players of the same gender.
function generateHeadToHeadQuestion(players, rng, isDaily = false) {
  if (!rng) rng = Math.random;
  if (!players || players.length < 2) return null;
  const goalScope = activeGoalSeasons().length > 0;
  const stats = [
    { key: 'goals', goals: true, kind: 'count', prompt: 'Who has scored more BUCS goals?',
      val: p => p.goals, ok: p => p.goalApps >= 3, fmt: p => `${p.goals} goals in ${p.goalApps} games` },
    { key: 'appearances', goals: false, kind: 'count', prompt: 'Who has played more BUCS matches?',
      val: p => p.appearances, ok: p => p.appearances >= 2, fmt: p => `${p.appearances} appearances` },
    { key: 'gpg', goals: true, kind: 'rate', prompt: 'Who has scored more goals per game?',
      val: p => p.goalsPerAppearance, ok: p => p.goalApps >= 5 && p.goals > 0,
      fmt: p => `${p.goalsPerAppearance.toFixed(2)} a game (${p.goals} in ${p.goalApps})` }
  ].filter(s => goalScope || !s.goals);
  const stat = stats[Math.floor(rng() * stats.length)];
  const sig = (a, b) => `h2h_${[a.name, b.name].sort().join('_')}_${stat.key}`;
  const pair = pickPair(familiarPool(players.filter(stat.ok)), stat.val,
    { kind: stat.kind, rng, isDaily, sameGroup: (a, b) => a.gender === b.gender, sig });
  if (!pair) return null;
  const [p1, p2] = pair;
  const w = stat.val(p1) > stat.val(p2) ? 0 : 1;
  const win = pair[w], lose = pair[1 - w];
  return {
    signature: sig(p1, p2),
    type: 'head_to_head',
    category: 'Player Comparison',
    prompt: stat.prompt,
    context: scopeText(p1.gender, stat.goals),
    options: pair.map(p => ({ title: p.name, subtitle: p.teams.map(squadShort).join(', '), val: stat.val(p), displayVal: stat.fmt(p) })),
    correctIndex: w,
    explanation: `${win.name}: ${stat.fmt(win)}. ${lose.name}: ${stat.fmt(lose)}.`
  };
}











// 1b. Squad Season Top Scorer (e.g., "Who was top scorer for the Open 1s in 24/25?")
function generateSquadSeasonTopScorerQuestion(rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (typeof SEASONS_DATA === 'undefined') return null;

  const squadDisplayMap = {
    'Open 1': { full: 'Bristol Open 1st Team', short: 'Open 1s', filter: t => {
      const s = t.toLowerCase();
      return (s.includes('open 1') || s.includes("men's 1")) && !s.includes("women's");
    }},
    'Open 2': { full: 'Bristol Open 2nd Team', short: 'Open 2s', filter: t => {
      const s = t.toLowerCase();
      return (s.includes('open 2') || s.includes("men's 2")) && !s.includes("women's");
    }},
    'Female 1': { full: "Bristol Women's 1st Team", short: "Women's 1s", filter: t => {
      const s = t.toLowerCase();
      return s.includes('female 1') || s.includes("women's 1");
    }},
    'Female 2': { full: "Bristol Women's 2nd Team", short: "Women's 2s", filter: t => {
      const s = t.toLowerCase();
      return s.includes('female 2') || s.includes("women's 2");
    }}
  };

  let allSquadKeys = ['Open 1', 'Open 2', 'Female 1', 'Female 2'];
  if (isDaily) {
    if (category === 'mens') allSquadKeys = ['Open 1', 'Open 2'];
    else if (category === 'womens') allSquadKeys = ['Female 1', 'Female 2'];
  }
  const allSeasons = GOAL_SEASONS;
  const candidateSquadKeys = isDaily ? allSquadKeys : gameState.activeTeams.filter(t => squadDisplayMap[t]);
  const candidateSeasons = levelSeasons(isDaily ? allSeasons : activeGoalSeasons());
  if (candidateSquadKeys.length === 0 || candidateSeasons.length === 0) return null;

  const shuffledSquads = seededShuffle(candidateSquadKeys, rng);
  const shuffledSeasons = seededShuffle(candidateSeasons, rng);

  for (const squadKey of shuffledSquads) {
    const squadInfo = squadDisplayMap[squadKey];
    for (const seasonName of shuffledSeasons) {
      const sKey = seasonKeyMap[seasonName] || seasonName;
      const sData = SEASONS_DATA[sKey];
      if (!sData || !sData.players) continue;
      const squadMeta = (sData.teams || []).find(t => t.squad === squadKey);
      if (!squadMeta || !squadMeta.scorersRecorded) continue;

      // Extract players who played for this squad in this season, or have squad-specific breakdown
      const eligible = sData.players.filter(p => {
        const pTeams = p.teams || [];
        const matchesCurrentSquad = pTeams.some(t => squadInfo.filter(t));
        if (!matchesCurrentSquad) return false;

        // If player has squadAppearances breakdown, ensure they made >= 1 app for this squad
        if (p.squadAppearances && p.squadAppearances[squadKey] !== undefined) {
          return p.squadAppearances[squadKey] >= 1;
        }

        // If player has squadGoals breakdown, check total appearances
        if (p.squadGoals && p.squadGoals[squadKey] !== undefined) {
          return (p.appearances >= 1);
        }

        // If player played for multiple squads and goals are not segregated,
        // do not bleed aggregate 1st team goals into 2nd team (or vice-versa)
        // Only include if player played exclusively for this squad
        const playedOtherSquadsInSeason = pTeams.some(t => !squadInfo.filter(t));
        return !playedOtherSquadsInSeason && (p.appearances >= 1);
      }).map(p => {
        const goalsForSquad = (p.squadGoals && p.squadGoals[squadKey] !== undefined) ? p.squadGoals[squadKey] : p.goals;
        const appsForSquad = (p.squadAppearances && p.squadAppearances[squadKey] !== undefined) ? p.squadAppearances[squadKey] : p.appearances;
        return {
          name: p.name,
          goals: goalsForSquad,
          appearances: appsForSquad
        };
      });

      if (eligible.length < 4) continue;

      // Try random 4-player subsets from eligible so the winner is the highest of the four,
      // not necessarily the squad's #1 overall season goalscorer
      const shuffledEligible = seededShuffle(eligible, rng);
      let chosenFour = null;
      let winner = null;

      for (let attempt = 0; attempt < 12; attempt++) {
        const sample = seededShuffle(shuffledEligible, rng).slice(0, 4);
        if (sample.length < 4) continue;

        const sampleSorted = [...sample].sort((a, b) => b.goals - a.goals);
        const topOfFour = sampleSorted[0];
        const secondOfFour = sampleSorted[1];

        // Ensure clear winner with at least 1 goal and no tie for first place among the 4
        if (topOfFour.goals > 0 && topOfFour.goals > secondOfFour.goals) {
          chosenFour = sample;
          winner = topOfFour;
          break;
        }
      }

      if (!chosenFour || !winner) continue;

      // Season label for prompt: e.g. "2024/25" -> "24/25"
      const shortSeason = seasonName.length === 7 ? seasonName.slice(2, 4) + '/' + seasonName.slice(5, 7) : seasonName;
      const sig = `top_scorer_${squadKey}_${sKey}_${chosenFour.map(p => p.name.toLowerCase()).sort().join('_')}`;
      if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

      const rawOptions = chosenFour.map(p => ({
        title: toTitleCase(p.name),
        val: p.goals,
        displayVal: `${p.goals} goal${p.goals === 1 ? '' : 's'} (${p.appearances} app${p.appearances === 1 ? '' : 's'})`
      }));
      const options = seededShuffle(rawOptions, rng);

      const correctIdx = options.findIndex(opt => opt.title.toLowerCase() === winner.name.toLowerCase());

      return {
        signature: sig,
        type: 'quad_choice',
        category: 'Highest Season Goal Tally',
        prompt: `Who scored the most for ${squadInfo.short} in ${shortSeason}?`,
        context: '',
        options: options,
        correctIndex: correctIdx,
        explanation: `${toTitleCase(winner.name)} recorded the highest tally among these four players with ${winner.goals} goal${winner.goals === 1 ? '' : 's'} (${winner.appearances} appearance${winner.appearances === 1 ? '' : 's'}) for the ${squadInfo.short} during ${seasonName}.`
      };
    }
  }

  return null;
}











// 1c. Squad Season Highest Goals Per Game (e.g., "Who recorded the highest goals per game for the Open 1s in 24/25?")
function generateSquadSeasonHighestGpgQuestion(rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (typeof SEASONS_DATA === 'undefined') return null;

  const squadDisplayMap = {
    'Open 1': { full: 'Bristol Open 1st Team', short: 'Open 1s', filter: t => {
      const s = t.toLowerCase();
      return (s.includes('open 1') || s.includes("men's 1")) && !s.includes("women's");
    }},
    'Open 2': { full: 'Bristol Open 2nd Team', short: 'Open 2s', filter: t => {
      const s = t.toLowerCase();
      return (s.includes('open 2') || s.includes("men's 2")) && !s.includes("women's");
    }},
    'Female 1': { full: "Bristol Women's 1st Team", short: "Women's 1s", filter: t => {
      const s = t.toLowerCase();
      return s.includes('female 1') || s.includes("women's 1");
    }},
    'Female 2': { full: "Bristol Women's 2nd Team", short: "Women's 2s", filter: t => {
      const s = t.toLowerCase();
      return s.includes('female 2') || s.includes("women's 2");
    }}
  };

  let allSquadKeys = ['Open 1', 'Open 2', 'Female 1', 'Female 2'];
  if (isDaily) {
    if (category === 'mens') allSquadKeys = ['Open 1', 'Open 2'];
    else if (category === 'womens') allSquadKeys = ['Female 1', 'Female 2'];
  }
  const allSeasons = GOAL_SEASONS;
  const candidateSquadKeys = isDaily ? allSquadKeys : gameState.activeTeams.filter(t => squadDisplayMap[t]);
  const candidateSeasons = levelSeasons(isDaily ? allSeasons : activeGoalSeasons());
  if (candidateSquadKeys.length === 0 || candidateSeasons.length === 0) return null;

  const shuffledSquads = seededShuffle(candidateSquadKeys, rng);
  const shuffledSeasons = seededShuffle(candidateSeasons, rng);

  for (const squadKey of shuffledSquads) {
    const squadInfo = squadDisplayMap[squadKey];
    for (const seasonName of shuffledSeasons) {
      const sKey = seasonKeyMap[seasonName] || seasonName;
      const sData = SEASONS_DATA[sKey];
      if (!sData || !sData.players) continue;
      const squadMeta = (sData.teams || []).find(t => t.squad === squadKey);
      if (!squadMeta || !squadMeta.scorersRecorded) continue;

      // Extract players who played for this squad in this season, requiring >= 2 apps and >= 1 goal
      const eligible = sData.players.filter(p => {
        const pTeams = p.teams || [];
        const matchesCurrentSquad = pTeams.some(t => squadInfo.filter(t));
        if (!matchesCurrentSquad) return false;

        if (p.squadGoals && p.squadGoals[squadKey] !== undefined) {
          const appsForSquad = (p.squadAppearances && p.squadAppearances[squadKey] !== undefined) ? p.squadAppearances[squadKey] : p.appearances;
          return (appsForSquad >= 2) && (p.squadGoals[squadKey] >= 1);
        }

        const playedOtherSquadsInSeason = pTeams.some(t => !squadInfo.filter(t));
        return !playedOtherSquadsInSeason && (p.appearances >= 2) && (p.goals >= 1);
      });

      if (eligible.length < 4) continue;

      // Calculate goals per appearance ratio for this specific squad
      const enriched = eligible.map(p => {
        const squadGoals = (p.squadGoals && p.squadGoals[squadKey] !== undefined) ? p.squadGoals[squadKey] : p.goals;
        const appsForSquad = (p.squadGoalApps && p.squadGoalApps[squadKey] !== undefined) ? p.squadGoalApps[squadKey] : p.appearances;
        const gpg = appsForSquad > 0 ? (squadGoals / appsForSquad) : 0;
        return {
          name: p.name,
          goals: squadGoals,
          appearances: appsForSquad,
          gpg: parseFloat(gpg.toFixed(3)),
          displayGpg: (gpg).toFixed(2)
        };
      });

      // Sort descending by GPG, tiebreak by total goals
      enriched.sort((a, b) => b.gpg - a.gpg || b.goals - a.goals);
      const topLeader = enriched[0];

      // Guard: must have a strictly higher GPG than runner-up (no tie for 1st)
      if (topLeader.gpg <= enriched[1].gpg) continue;

      // Select 3 distractors from remaining players
      const distractors = enriched.slice(1);
      const shuffledDistractors = seededShuffle(distractors, rng).slice(0, 3);
      if (shuffledDistractors.length < 3) continue;

      const shortSeason = seasonName.length === 7 ? seasonName.slice(2, 4) + '/' + seasonName.slice(5, 7) : seasonName;
      const sig = `top_gpg_${squadKey}_${sKey}`;
      if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

      const rawOptions = [topLeader, ...shuffledDistractors].map(p => ({
        title: toTitleCase(p.name),
        val: p.gpg,
        displayVal: `${p.displayGpg} goals/game (${p.goals} goals in ${p.appearances} apps)`
      }));
      const options = seededShuffle(rawOptions, rng);

      const correctIdx = options.findIndex(opt => opt.title.toLowerCase() === topLeader.name.toLowerCase());

      return {
        signature: sig,
        type: 'quad_choice',
        category: 'Goals Per Game',
        prompt: `Who averaged the highest goals per game for the ${squadInfo.short} in ${shortSeason}?`,
        context: `Min. 2 appearances`,
        options: options,
        correctIndex: correctIdx,
        explanation: `${toTitleCase(topLeader.name)} recorded the highest scoring rate for the ${squadInfo.short} in ${seasonName} with ${topLeader.displayGpg} goals/game (${topLeader.goals} goals across ${topLeader.appearances} appearances).`
      };
    }
  }

  return null;
}











// --------------------------------------------------------------------------
// NEW QUESTION FORMATS (IDEAS 2, 3, 4, 6, 7)
// --------------------------------------------------------------------------





// Idea 2: "The Efficiency Benchmark" (1v1 Goals-Per-Game Comparison in a Specific Season)
// 1d. Who scored more in one season (any two players' best seasons).
function generateEfficiencyBenchmarkQuestion(players, rng, isDaily = false) {
  if (!rng) rng = Math.random;
  if (!players || players.length < 2) return null;
  for (const sName of seededShuffle(activeGoalSeasons(), rng)) {
    const cands = familiarPool(players.filter(p => p.perSeason[sName] && p.perSeason[sName].goalApps >= 3 && p.perSeason[sName].goals >= 1))
      .map(p => {
        const s = p.perSeason[sName];
        return { ...p, sGoals: s.goals, sApps: s.goalApps, sTeams: s.teams, gpg: s.goals / s.goalApps };
      });
    const sig = (a, b) => `eff_${sName}_${[a.name, b.name].sort().join('_')}`;
    const pair = pickPair(cands, c => parseFloat(c.gpg.toFixed(2)), { kind: 'rate', rng, isDaily, sameGroup: (a, b) => a.gender === b.gender, sig });
    if (!pair) continue;
    const fmt = c => `${c.gpg.toFixed(2)} a game (${c.sGoals} in ${c.sApps})`;
    const w = pair[0].gpg > pair[1].gpg ? 0 : 1;
    return {
      signature: sig(pair[0], pair[1]),
      type: 'head_to_head',
      category: 'Season Goals per Game',
      prompt: `Who scored more goals per game in ${sName}?`,
      context: `${squadsLabel(pair[0].gender)} · BUCS matches in ${sName} · at least 3 games`,
      options: pair.map(c => ({ title: c.name, subtitle: c.sTeams.map(squadShort).join(', '), val: c.gpg, displayVal: fmt(c) })),
      correctIndex: w,
      explanation: `${pair[w].name}: ${fmt(pair[w])}. ${pair[1 - w].name}: ${fmt(pair[1 - w])}.`
    };
  }
  return null;
}

// Idea 3: "Matchday Mastermind" (Quad Choice: Highest Scoring Single Fixture)
// Highest scoring of four matches for one team in one season (off by default: needs remembering scores).
function generateFixtureHighScorerQuestion(rng, isDaily = false) {
  if (!rng) rng = Math.random;
  const bySquadSeason = {};
  activeMatches(false).forEach(m => { (bySquadSeason[m.squad + '|' + m.season] = bySquadSeason[m.squad + '|' + m.season] || []).push(m); });
  for (const key of seededShuffle(Object.keys(bySquadSeason), rng)) {
    const ms = bySquadSeason[key];
    if (ms.length < 4) continue;
    for (let attempt = 0; attempt < 10; attempt++) {
      const four = seededShuffle(ms, rng).slice(0, 4);
      const sorted = [...four].sort((a, b) => b.bristolScore - a.bristolScore);
      if (sorted[0].bristolScore === sorted[1].bristolScore) continue;
      const sig = `fx_high_${sorted[0].date}_${sorted[0].squad}`;
      if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;
      const options = four.map(m => ({
        title: `${m.isHome ? 'vs' : 'at'} ${oppShort(m.opponent)} (${m.formattedDate})`,
        val: m.bristolScore,
        displayVal: `${m.score} ${m.result === 'W' ? 'win' : (m.result === 'D' ? 'draw' : 'defeat')}`
      }));
      const top = sorted[0];
      return {
        signature: sig,
        type: 'quad_choice',
        category: 'Highest Scoring Match',
        prompt: `In which of these ${seasonFromShort(top.season)} matches did the ${SQUAD_LABEL[top.squad]} score the most goals?`,
        context: '',
        options: options,
        correctIndex: four.indexOf(top),
        explanation: `The ${SQUAD_LABEL[top.squad]} scored ${top.bristolScore} ${top.isHome ? 'at home to' : 'away at'} ${oppShort(top.opponent)} on ${top.formattedDate} (${top.score}).`
      };
    }
  }
  return null;
} // Idea 4: "Iron Man / Iron Woman" (1v1 Most Total Caps / Appearances)
// Who has played more matches (two players of the same gender).
function generateTotalCapsQuestion(players, rng, isDaily = false) {
  if (!rng) rng = Math.random;
  if (!players || players.length < 2) return null;
  const sig = (a, b) => `caps_${[a.name, b.name].sort().join('_')}`;
  const pair = pickPair(familiarPool(players.filter(p => p.appearances >= 3)), p => p.appearances,
    { kind: 'count', rng, isDaily, sameGroup: (a, b) => a.gender === b.gender, sig });
  if (!pair) return null;
  const w = pair[0].appearances > pair[1].appearances ? 0 : 1;
  return {
    signature: sig(pair[0], pair[1]),
    type: 'head_to_head',
    category: 'Most Appearances',
    prompt: 'Who has played more BUCS matches for Bristol?',
    context: scopeText(pair[0].gender, false),
    options: pair.map(p => ({ title: p.name, subtitle: p.teams.map(squadShort).join(', '), val: p.appearances, displayVal: `${p.appearances} appearances` })),
    correctIndex: w,
    explanation: `${pair[w].name} has ${pair[w].appearances} appearances; ${pair[1 - w].name} has ${pair[1 - w].appearances}.`
  };
} // Idea 6: "The Milestone Race" (1v1: Who reached 25 or 10 career goals in fewer match appearances?)
function generateCenturyMilestoneRaceQuestion(players, rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;

  // Milestone targets: 25 goals or 10 goals
  const target = Math.floor(rng() * 2) === 0 ? 25 : 10;
  const listName = `milestones${target}`;
  const milestoneList = (typeof MATCH_STATS !== 'undefined' && MATCH_STATS[listName]) 
    ? MATCH_STATS[listName] 
    : [];

  if (milestoneList.length < 2) return null;

  // Filter pool by active players and category
  const eligible = milestoneList.filter(m => {
    const mName = m.player.toLowerCase();
    if (isDaily) {
      if (category !== 'mixed') {
        const pl = (players || []).find(p => p.name.toLowerCase() === mName);
        if (!pl) return false;
        if (category === 'mens' && pl.gender !== 'Open') return false;
        if (category === 'womens' && pl.gender !== 'Female') return false;
      }
      return true;
    }
    // Normal game mode: player, squad, and milestone season must match active filters
    if (gameState.activeSeasons && gameState.activeSeasons.length > 0 && !gameState.activeSeasons.includes(seasonFromShort(m.season))) {
      return false;
    }
    if (m.bristolTeam && !squadMatchesActive(m.bristolTeam)) return false;
    if (players && players.length > 0) {
      const inPool = players.some(p => p.name.toLowerCase() === mName);
      if (!inPool) return false;
    }
    return true;
  });
  if (eligible.length < 2) return null;
  const pool = eligible;

  const shuffled = seededShuffle(pool, rng);
  for (let i = 0; i < shuffled.length - 1; i++) {
    for (let j = i + 1; j < shuffled.length; j++) {
      const p1 = shuffled[i];
      const p2 = shuffled[j];
      if (p1.apps === p2.apps) continue;
      if (p1.gender && p2.gender && p1.gender !== p2.gender) continue;

      const sig = `m${target}_${[p1.player, p2.player].sort().join('_')}`;
      if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

      // Fewer appearances = winner
      const winner = p1.apps < p2.apps ? 0 : 1;
      const winnerObj = winner === 0 ? p1 : p2;
      const loserObj = winner === 0 ? p2 : p1;

      return {
        signature: sig,
        type: 'head_to_head',
        category: 'Milestone Race',
        prompt: `Who reached ${target} career BUCS goals in fewer match appearances?`,
        context: `Career BUCS games with recorded scorers`,
        options: [
          {
            title: toTitleCase(p1.player),
            subtitle: "Bristol Water Polo",
            val: -p1.apps, // negative so fewer caps = higher val
            displayVal: `${p1.apps} appearances (Game: ${p1.date} vs ${p1.opponent})`
          },
          {
            title: toTitleCase(p2.player),
            subtitle: "Bristol Water Polo",
            val: -p2.apps,
            displayVal: `${p2.apps} appearances (Game: ${p2.date} vs ${p2.opponent})`
          }
        ],
        correctIndex: winner,
        explanation: `${toTitleCase(winnerObj.player)}: ${winnerObj.apps} apps; ${toTitleCase(loserObj.player)}: ${loserObj.apps} apps.`
      };
    }
  }
  return null;
} // Idea 7: "Season-over-Season Jump" (1v1: Who increased their goal tally by more between consecutive seasons?)
// Season-to-season jump in goals (off by default).
function generateSeasonScoringJumpQuestion(players, rng, isDaily = false) {
  if (!rng) rng = Math.random;
  const seasons = [...activeGoalSeasons()].sort();
  const pairs = [];
  for (let i = 0; i < seasons.length - 1; i++) pairs.push([seasons[i], seasons[i + 1]]);
  for (const [s1, s2] of seededShuffle(pairs, rng)) {
    const cands = familiarPool(players.filter(p => p.perSeason[s1] && p.perSeason[s2] && p.perSeason[s1].goalApps > 0 && p.perSeason[s2].goalApps > 0))
      .map(p => ({ ...p, g1: p.perSeason[s1].goals, g2: p.perSeason[s2].goals, jump: p.perSeason[s2].goals - p.perSeason[s1].goals }));
    const sig = (a, b) => `jump_${s1}_${[a.name, b.name].sort().join('_')}`;
    const pair = pickPair(cands, c => c.jump, { kind: 'count', rng, isDaily, sameGroup: (a, b) => a.gender === b.gender, sig });
    if (!pair) continue;
    const f = v => (v >= 0 ? `+${v}` : `${v}`);
    const w = pair[0].jump > pair[1].jump ? 0 : 1;
    return {
      signature: sig(pair[0], pair[1]),
      type: 'head_to_head',
      category: 'Biggest Improvement',
      prompt: `Whose goal tally went up more from ${s1} to ${s2}?`,
      context: `${squadsLabel(pair[0].gender)} · BUCS goals in each season`,
      options: pair.map(c => ({ title: c.name, subtitle: c.teams.map(squadShort).join(', '), val: c.jump, displayVal: `${f(c.jump)} (${c.g1} → ${c.g2})` })),
      correctIndex: w,
      explanation: `${pair[w].name} went ${pair[w].g1} → ${pair[w].g2} (${f(pair[w].jump)}); ${pair[1 - w].name} went ${pair[1 - w].g1} → ${pair[1 - w].g2} (${f(pair[1 - w].jump)}).`
    };
  }
  return null;
}

// --------------------------------------------------------------------------
// NEW QUESTION TYPES (Peak Season 1v1, Single Game Peak 1v1, Match Top Scorer)
// --------------------------------------------------------------------------

// 1. "Who has had a higher peak scoring season, Player A vs Player B"
// Whose best season had more goals.
function generateHigherPeakSeasonQuestion(players, rng, isDaily = false) {
  if (!rng) rng = Math.random;
  if (!players || players.length < 2) return null;
  const cands = [];
  players.forEach(p => {
    let best = null;
    Object.entries(p.perSeason).forEach(([s, st]) => {
      if (st.goalApps > 0 && (!best || st.goals > best.goals)) best = { season: s, goals: st.goals, teams: st.teams };
    });
    if (best && best.goals >= 1) cands.push({ ...p, peak: best });
  });
  const sig = (a, b) => `peak_season_${[a.name, b.name].sort().join('_')}`;
  const pair = pickPair(familiarPool(cands), c => c.peak.goals, { kind: 'count', rng, isDaily, sameGroup: (a, b) => a.gender === b.gender, sig });
  if (!pair) return null;
  const w = pair[0].peak.goals > pair[1].peak.goals ? 0 : 1;
  const fmt = c => `${c.peak.goals} goals in ${c.peak.season} (${c.peak.teams.map(squadShort).join(', ')})`;
  return {
    signature: sig(pair[0], pair[1]),
    type: 'head_to_head',
    category: 'Best Season',
    prompt: 'Whose best season had more goals?',
    context: scopeText(pair[0].gender, true),
    options: pair.map(c => ({ title: c.name, subtitle: c.teams.map(squadShort).join(', '), val: c.peak.goals, displayVal: fmt(c) })),
    correctIndex: w,
    explanation: `${pair[w].name}'s best: ${fmt(pair[w])}. ${pair[1 - w].name}'s best: ${fmt(pair[1 - w])}.`
  };
}

// 2. "Who has recorded more goals in a single BUCS game, Player A or Player B"
// Most goals in a single match, worked out from the matches in play.
function generateSingleGamePeakQuestion(rng, isDaily = false) {
  if (!rng) rng = Math.random;
  const best = new Map();
  activeMatches(true).forEach(m => {
    m.roster.forEach(r => {
      const cur = best.get(r.name);
      if (r.goals >= 1 && (!cur || r.goals > cur.goals)) best.set(r.name, { name: r.name, goals: r.goals, m, gender: m.gender });
    });
  });
  const known = new Map(gameState.filteredPlayers.map(p => [p.name, p]));
  const cands = [...best.values()].filter(c => c.goals >= 2 && known.has(c.name)).map(c => ({ ...known.get(c.name), peak: c }));
  const sig = (a, b) => `single_game_${[a.name, b.name].sort().join('_')}`;
  const pair = pickPair(familiarPool(cands), c => c.peak.goals, { kind: 'small', rng, isDaily, sameGroup: (a, b) => a.gender === b.gender, sig });
  if (!pair) return null;
  const fmt = c => `${c.peak.goals} goals ${c.peak.m.isHome ? 'vs' : 'at'} ${oppShort(c.peak.m.opponent)}, ${c.peak.m.formattedDate}`;
  const w = pair[0].peak.goals > pair[1].peak.goals ? 0 : 1;
  return {
    signature: sig(pair[0], pair[1]),
    type: 'head_to_head',
    category: 'Most Goals in One Match',
    prompt: 'Who has scored more goals in a single BUCS match?',
    context: scopeText(pair[0].gender, true),
    options: pair.map(c => ({ title: c.name, subtitle: c.teams.map(squadShort).join(', '), val: c.peak.goals, displayVal: fmt(c) })),
    correctIndex: w,
    explanation: `${pair[w].name}: ${fmt(pair[w])}. ${pair[1 - w].name}: ${fmt(pair[1 - w])}.`
  };
}

// 3. "Guess the bristol top scorer from a game from options (options all played, prioritise scorers)"
// Top scorer in one match. Easier levels use more recent matches.
function generateGameTopScorerQuestion(rng, isDaily = false) {
  if (!rng) rng = Math.random;
  const recent = recentSeasonsForLevel();
  let ms = activeMatches(true).filter(m => recent.includes(seasonFromShort(m.season)));
  if (ms.length === 0) ms = activeMatches(true);
  for (const m of seededShuffle(ms, rng)) {
    if (!m.topScorer || !m.roster || m.roster.length < 4) continue;
    if (m.runnerUp && m.runnerUp.goals === m.topScorer.goals) continue;
    const sig = `game_top_${m.date}_${m.squad}`;
    if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;
    const others = m.roster.filter(p => p.name !== m.topScorer.name);
    const picks = [...seededShuffle(others.filter(p => p.goals > 0), rng), ...seededShuffle(others.filter(p => p.goals === 0), rng)].slice(0, 3);
    if (picks.length < 3) continue;
    const options = seededShuffle([m.topScorer, ...picks], rng).map(p => ({
      title: p.name, val: p.goals, displayVal: `${p.goals} goal${p.goals === 1 ? '' : 's'}`
    }));
    const resultWord = m.result === 'W' ? 'won' : (m.result === 'D' ? 'drew' : 'lost');
    return {
      signature: sig,
      type: 'quad_choice',
      category: 'Match Top Scorer',
      prompt: `Who was top scorer when the ${SQUAD_LABEL[m.squad]} ${resultWord} ${m.score} ${m.isHome ? 'at home to' : 'away at'} ${oppShort(m.opponent)}?`,
      context: `${m.formattedDate} · ${seasonFromShort(m.season)} · ${m.competition || 'BUCS'} · all four played in this match`,
      options: options,
      correctIndex: options.findIndex(o => o.title === m.topScorer.name),
      explanation: `${m.topScorer.name} scored ${m.topScorer.goals} in the ${m.score} ${m.result === 'W' ? 'win' : (m.result === 'D' ? 'draw' : 'defeat')} ${m.isHome ? 'vs' : 'at'} ${oppShort(m.opponent)} on ${m.formattedDate}.`
    };
  }
  return null;
}


// 2. Dynamic Combined Group Goals: Tuned by Difficulty (1-5 Goals on Hard)
// Which group of 2-3 players has more goals between them.
function generateGroupCombinedQuestion(players, rng) {
  if (!rng) rng = Math.random;
  const scorers = familiarPool(players.filter(p => p.goals > 0 && p.goalApps >= 3));
  const byGender = { Open: scorers.filter(p => p.gender === 'Open'), Female: scorers.filter(p => p.gender === 'Female') };
  const genders = Object.keys(byGender).filter(g => byGender[g].length >= 6);
  if (genders.length === 0) return null;
  const gender = genders[Math.floor(rng() * genders.length)];
  const pool = byGender[gender];
  const maxDiff = getDiffTolerance('group_goals');
  const minDiff = getLevel() === 'easy' ? 8 : 1;
  for (let attempt = 0; attempt < 200; attempt++) {
    const shuffled = seededShuffle(pool, rng);
    const sizeA = attempt % 2 === 0 ? 2 : 3, sizeB = attempt % 3 === 0 ? 2 : 3;
    const groupA = shuffled.slice(0, sizeA), groupB = shuffled.slice(sizeA, sizeA + sizeB);
    const totalA = groupA.reduce((s, p) => s + p.goals, 0), totalB = groupB.reduce((s, p) => s + p.goals, 0);
    const diff = Math.abs(totalA - totalB);
    if (diff === 0 || diff > maxDiff || (diff < minDiff && attempt < 150)) continue;
    const sig = `grp_${[groupA.map(p => p.name).sort().join('_'), groupB.map(p => p.name).sort().join('_')].sort().join('__')}`;
    if (gameState.recentQuestionSignatures.includes(sig)) continue;
    return {
      signature: sig,
      type: 'group_combined',
      category: 'Group Goals',
      prompt: 'Which group has scored more BUCS goals between them?',
      context: scopeText(gender, true),
      groupA: { name: 'Group 1', members: groupA.map(p => ({ name: p.name, goals: p.goals })), total: totalA },
      groupB: { name: 'Group 2', members: groupB.map(p => ({ name: p.name, goals: p.goals })), total: totalB },
      correctIndex: totalA > totalB ? 0 : 1,
      explanation: `${totalA > totalB ? 'Group 1' : 'Group 2'} scored ${Math.max(totalA, totalB)}, ${diff} more than the other group's ${Math.min(totalA, totalB)}.`
    };
  }
  return null;
}

// Dynamic Duos: which pair of teammates has won more BUCS matches together (wins always > 0).
function generateDynamicDuosQuestion(rng) {
  if (!rng) rng = Math.random;
  const matches = activeMatches(false).filter(m => Array.isArray(m.roster) && m.roster.length >= 2);
  if (matches.length === 0) return null;

  const byGender = { Open: new Map(), Female: new Map() };
  matches.forEach(m => {
    const g = m.gender === 'Female' ? 'Female' : 'Open';
    const pairMap = byGender[g];
    const names = [...new Set(m.roster.map(p => p && p.name).filter(Boolean))].sort();
    const isWin = m.result === 'W';
    for (let i = 0; i < names.length; i++) {
      for (let j = i + 1; j < names.length; j++) {
        const key = `${names[i]}|||${names[j]}`;
        let rec = pairMap.get(key);
        if (!rec) {
          rec = { p1: names[i], p2: names[j], wins: 0, played: 0 };
          pairMap.set(key, rec);
        }
        rec.played += 1;
        if (isWin) rec.wins += 1;
      }
    }
  });

  // Strictly enforce wins > 0 for every candidate pair
  const validGenders = Object.keys(byGender).filter(g => {
    const pairs = Array.from(byGender[g].values()).filter(r => r.wins > 0);
    return pairs.length >= 4;
  });
  if (validGenders.length === 0) return null;

  const gender = validGenders[Math.floor(rng() * validGenders.length)];
  const allWinningPairs = Array.from(byGender[gender].values()).filter(r => r.wins > 0);

  const lvl = getLevel();
  const minDiff = lvl === 'easy' ? 4 : (lvl === 'medium' ? 2 : 1);
  const maxDiff = lvl === 'hard' ? 4 : (lvl === 'medium' ? 10 : 999);

  let fallback = null;
  for (let attempt = 0; attempt < 250; attempt++) {
    const a = allWinningPairs[Math.floor(rng() * allWinningPairs.length)];
    const b = allWinningPairs[Math.floor(rng() * allWinningPairs.length)];
    if (!a || !b) continue;
    // Require 4 distinct players
    if (a.p1 === b.p1 || a.p1 === b.p2 || a.p2 === b.p1 || a.p2 === b.p2) continue;
    if (a.wins <= 0 || b.wins <= 0 || a.wins === b.wins) continue;

    const sig = `duo_${[`${a.p1}_${a.p2}`, `${b.p1}_${b.p2}`].sort().join('__')}`;
    if (gameState.recentQuestionSignatures.includes(sig)) continue;

    const diff = Math.abs(a.wins - b.wins);
    if (!fallback) fallback = { a, b, sig };
    if (diff < minDiff || diff > maxDiff) continue;

    const winner = a.wins > b.wins ? a : b;
    const loser = a.wins > b.wins ? b : a;
    const winnerLabel = a.wins > b.wins ? 'Duo 1' : 'Duo 2';
    return {
      signature: sig,
      type: 'dynamic_duos',
      category: 'Dynamic Duos',
      prompt: 'Which duo has won more official BUCS matches together?',
      context: scopeText(gender, false),
      groupA: {
        name: 'Duo 1',
        members: [{ name: a.p1 }, { name: a.p2 }],
        total: a.wins,
        totalLabel: `${a.wins} Win${a.wins === 1 ? '' : 's'} Together (${a.played} played)`
      },
      groupB: {
        name: 'Duo 2',
        members: [{ name: b.p1 }, { name: b.p2 }],
        total: b.wins,
        totalLabel: `${b.wins} Win${b.wins === 1 ? '' : 's'} Together (${b.played} played)`
      },
      correctIndex: a.wins > b.wins ? 0 : 1,
      explanation: `${winnerLabel} (${winner.p1} & ${winner.p2}) have won ${winner.wins} BUCS match${winner.wins === 1 ? '' : 'es'} together (${winner.played} played), ahead of ${loser.p1} & ${loser.p2} with ${loser.wins} (${loser.played} played).`
    };
  }

  if (fallback) {
    const { a, b, sig } = fallback;
    const winner = a.wins > b.wins ? a : b;
    const loser = a.wins > b.wins ? b : a;
    const winnerLabel = a.wins > b.wins ? 'Duo 1' : 'Duo 2';
    return {
      signature: sig,
      type: 'dynamic_duos',
      category: 'Dynamic Duos',
      prompt: 'Which duo has won more official BUCS matches together?',
      context: scopeText(gender, false),
      groupA: {
        name: 'Duo 1',
        members: [{ name: a.p1 }, { name: a.p2 }],
        total: a.wins,
        totalLabel: `${a.wins} Win${a.wins === 1 ? '' : 's'} Together (${a.played} played)`
      },
      groupB: {
        name: 'Duo 2',
        members: [{ name: b.p1 }, { name: b.p2 }],
        total: b.wins,
        totalLabel: `${b.wins} Win${b.wins === 1 ? '' : 's'} Together (${b.played} played)`
      },
      correctIndex: a.wins > b.wins ? 0 : 1,
      explanation: `${winnerLabel} (${winner.p1} & ${winner.p2}) have won ${winner.wins} BUCS match${winner.wins === 1 ? '' : 'es'} together (${winner.played} played), ahead of ${loser.p1} & ${loser.p2} with ${loser.wins} (${loser.played} played).`
    };
  }
  return null;
}











// 3. Dynamic Drag & Rank: Order 3–4 Players (Guaranteed No Ties, Single Gender Category)
// Rank 3-4 players by goals or appearances.
function generateOrderingQuestion(players, rng, isDaily = false) {
  if (!rng) rng = Math.random;
  if (!players || players.length < 3) return null;
  const lvl = getLevel();
  const count = isDaily || lvl !== 'easy' ? 4 : 3;
  const goalScope = activeGoalSeasons().length > 0;
  const stats = [
    { key: 'goals', goals: true, prompt: 'Rank these players by BUCS goals, most first', val: p => p.goals, ok: p => p.goalApps >= 3 && p.goals > 0, fmt: v => `${v} goals` },
    { key: 'appearances', goals: false, prompt: 'Rank these players by BUCS appearances, most first', val: p => p.appearances, ok: p => p.appearances >= 2, fmt: v => `${v} appearances` }
  ].filter(s => goalScope || !s.goals);
  const stat = stats[Math.floor(rng() * stats.length)];
  const pool = familiarPool(players.filter(stat.ok));
  const genders = ['Open', 'Female'].filter(g => pool.filter(p => p.gender === g).length >= count);
  if (genders.length === 0) return null;
  const gender = genders[Math.floor(rng() * genders.length)];
  // Easy: prefer well-spread values, stepping down gracefully on compact single-season pools.
  const gapSteps = lvl === 'easy' ? [4, 2, 1] : (lvl === 'medium' ? [2, 1] : [1]);
  const genderPool = pool.filter(p => p.gender === gender);
  let selected = [];
  for (const minGap of gapSteps) {
    selected = [];
    for (const p of seededShuffle(genderPool, rng)) {
      const v = stat.val(p);
      if (selected.every(s => Math.abs(s.val - v) >= minGap)) {
        selected.push({ id: p.name.replace(/[^A-Za-z0-9]+/g, '_'), name: p.name, teams: p.teams.map(squadShort).join(', '), val: v, displayVal: stat.fmt(v) });
        if (selected.length === count) break;
      }
    }
    if (selected.length === count) break;
  }
  if (selected.length < count) return null;
  const sortedDesc = [...selected].sort((a, b) => b.val - a.val);
  const sig = `order_${sortedDesc.map(x => x.id).join('_')}_${stat.key}`;
  if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) return null;
  let scrambled = seededShuffle(selected, rng);
  if (scrambled.map(x => x.id).join() === sortedDesc.map(x => x.id).join()) scrambled = [scrambled[1], scrambled[0], ...scrambled.slice(2)];
  return {
    signature: sig,
    type: 'ordering',
    category: 'Rank the Players',
    prompt: stat.prompt,
    context: scopeText(gender, stat.goals),
    items: scrambled,
    correctOrderIds: sortedDesc.map(x => x.id),
    sortedItems: sortedDesc,
    explanation: 'Correct order: ' + sortedDesc.map((x, i) => `${i + 1}. ${x.name} (${x.displayVal})`).join(', ')
  };
}

// 4. Dynamic Single-Season Peak: Directly compares a player's real seasons in data
// In which of two seasons did a player score more.
function generateSeasonPeakQuestion(players, rng) {
  if (!rng) rng = Math.random;
  for (const p of seededShuffle(familiarPool(players), rng)) {
    const seasons = Object.keys(p.perSeason).filter(s => p.perSeason[s].goalApps > 0);
    if (seasons.length < 2) continue;
    const [s1, s2] = seededShuffle(seasons, rng).slice(0, 2).sort();
    const a = p.perSeason[s1], b = p.perSeason[s2];
    if (a.goals === b.goals) continue;
    const sig = `peak_${p.name}_${s1}_${s2}`;
    if (gameState.recentQuestionSignatures.includes(sig)) continue;
    const opt = (s, st) => ({ title: s, subtitle: st.teams.map(squadShort).join(', '), val: st.goals, displayVal: `${st.goals} goals in ${st.goalApps} games` });
    return {
      signature: sig,
      type: 'season_peak',
      category: 'Which Season?',
      prompt: `In which season did ${p.name} score more BUCS goals?`,
      context: `${squadsLabel(p.gender)} · goals for the selected teams`,
      options: [opt(s1, a), opt(s2, b)],
      correctIndex: a.goals > b.goals ? 0 : 1,
      explanation: `${p.name} scored ${a.goals} in ${s1} (${a.goalApps} games) and ${b.goals} in ${s2} (${b.goalApps} games).`
    };
  }
  return null;
}











// 5. Official Match Outcome Trivia (100% Scraped & Verified BUCS Match Sheets)
// Did Bristol win a given match? (off by default: needs remembering results)
function generateMatchTriviaQuestion(rng) {
  if (!rng) rng = Math.random;
  const recent = recentSeasonsForLevel();
  const ms = activeMatches(false).filter(m => recent.includes(seasonFromShort(m.season)));
  const m = seededShuffle(ms, rng).find(x => !gameState.recentQuestionSignatures.includes(`trivia_${x.date}_${x.squad}`));
  if (!m) return null;
  const word = m.result === 'W' ? 'Won' : (m.result === 'D' ? 'Drew' : 'Lost');
  return {
    signature: `trivia_${m.date}_${m.squad}`,
    type: 'match_trivia',
    category: 'Match Result',
    prompt: `Did the ${SQUAD_LABEL[m.squad]} beat ${oppShort(m.opponent)} ${m.isHome ? 'at home' : 'away'} on ${m.formattedDate}?`,
    context: `${seasonFromShort(m.season)} · ${m.competition || 'BUCS'}`,
    options: [
      { title: 'Yes, Bristol won', subtitle: '', val: 'W', displayVal: `${word} ${m.score}` },
      { title: 'No, a draw or defeat', subtitle: '', val: 'L', displayVal: `${word} ${m.score}` }
    ],
    correctIndex: m.result === 'W' ? 0 : 1,
    explanation: `The ${SQUAD_LABEL[m.squad]} ${word.toLowerCase()} ${m.score} ${m.isHome ? 'at home to' : 'away at'} ${oppShort(m.opponent)}.`
  };
}

// 6. Specific Match Goal Differential: Which game had a superior positive goal difference? (100% Real Scraped Fixtures)
// Which of two matches had the better goal difference for one team in one season (off by default).
function generateTeamGoalDifferentialQuestion(rng) {
  if (!rng) rng = Math.random;
  const groups = {};
  activeMatches(false).forEach(m => { (groups[m.squad + '|' + m.season] = groups[m.squad + '|' + m.season] || []).push(m); });
  for (const key of seededShuffle(Object.keys(groups), rng)) {
    const gd = m => m.bristolScore - m.oppScore;
    const pair = pickPair(groups[key], gd, { kind: 'count', rng, sig: (a, b) => `diff_${a.date}_${b.date}_${a.squad}` });
    if (!pair) continue;
    const fmt = m => `${gd(m) > 0 ? '+' : ''}${gd(m)} (${m.score})`;
    const w = gd(pair[0]) > gd(pair[1]) ? 0 : 1;
    const m0 = pair[0];
    return {
      signature: `diff_${pair[0].date}_${pair[1].date}_${m0.squad}`,
      type: 'team_goal_differential',
      category: 'Better Result',
      prompt: `Which was the better result for the ${SQUAD_LABEL[m0.squad]} in ${seasonFromShort(m0.season)}?`,
      context: `By goal difference`,
      options: pair.map(m => ({ title: `${m.isHome ? 'vs' : 'at'} ${oppShort(m.opponent)} (${m.formattedDate})`, subtitle: '', val: gd(m), displayVal: fmt(m) })),
      correctIndex: w,
      explanation: `${pair[w].isHome ? 'vs' : 'at'} ${oppShort(pair[w].opponent)}: ${fmt(pair[w])}. ${pair[1 - w].isHome ? 'vs' : 'at'} ${oppShort(pair[1 - w].opponent)}: ${fmt(pair[1 - w])}.`
    };
  }
  return null;
}

// 7. Team Records vs Opponent (100% Verified Head-to-Head Records)
// Record against two opponents (off by default: win percentages are hard to know).
function generateTeamRecordQuestion(rng) {
  if (!rng) rng = Math.random;
  const recs = {};
  activeMatches(false).forEach(m => {
    const k = m.squad + '|' + oppShort(m.opponent);
    const r = recs[k] = recs[k] || { squad: m.squad, opp: oppShort(m.opponent), w: 0, d: 0, l: 0 };
    r[m.result === 'W' ? 'w' : (m.result === 'D' ? 'd' : 'l')] += 1;
  });
  const list = Object.values(recs).filter(r => r.w + r.d + r.l >= 2).map(r => ({ ...r, pct: Math.round(100 * r.w / (r.w + r.d + r.l)) }));
  for (const squad of seededShuffle([...new Set(list.map(r => r.squad))], rng)) {
    const pair = pickPair(list.filter(r => r.squad === squad), r => r.pct, { kind: 'count', rng, sig: (a, b) => `rec_${squad}_${[a.opp, b.opp].sort().join('_')}` });
    if (!pair) continue;
    const fmt = r => `Won ${r.w} of ${r.w + r.d + r.l} (${r.w}W ${r.d}D ${r.l}L)`;
    const w = pair[0].pct > pair[1].pct ? 0 : 1;
    return {
      signature: `rec_${squad}_${[pair[0].opp, pair[1].opp].sort().join('_')}`,
      type: 'team_opponent',
      category: 'Record vs Opponent',
      prompt: `Against which team have the ${SQUAD_LABEL[squad]} won a bigger share of their matches?`,
      context: `${SQUAD_LABEL[squad]} · BUCS matches ${seasonRangeLabel(gameState.activeSeasons)}`,
      options: pair.map(r => ({ title: r.opp, subtitle: '', val: r.pct, displayVal: fmt(r) })),
      correctIndex: w,
      explanation: `${pair[w].opp}: ${fmt(pair[w])}. ${pair[1 - w].opp}: ${fmt(pair[1 - w])}.`
    };
  }
  return null;
}

// 8. Dynamic Squad Season Campaign Win Rate: Compares a Bristol squad across seasons in data
// Which season did a team win a bigger share of matches (off by default).
function generateSquadSeasonWinRateQuestion(teams, rng) {
  if (!rng) rng = Math.random;
  const qualified = teams.filter(t => t.record.wins + t.record.draws + t.record.losses >= 4)
    .map(t => ({ ...t, games: t.record.wins + t.record.draws + t.record.losses, pct: Math.round(100 * t.record.wins / (t.record.wins + t.record.draws + t.record.losses)) }));
  const sig = (a, b) => `sq_wr_${[a.season + a.standardSquad, b.season + b.standardSquad].sort().join('_')}`;
  const pair = pickPair(qualified, t => t.pct, { kind: 'count', rng, sameGroup: (a, b) => getSquadGender(a.name) === getSquadGender(b.name), sig });
  if (!pair) return null;
  const fmt = t => `Won ${t.record.wins} of ${t.games} (${t.record.wins}W ${t.record.draws}D ${t.record.losses}L)`;
  const w = pair[0].pct > pair[1].pct ? 0 : 1;
  return {
    signature: sig(pair[0], pair[1]),
    type: 'squad_season_winrate',
    category: 'Best Season for a Team',
    prompt: 'Which team won a bigger share of its BUCS matches?',
    context: 'League and cup matches played in that season',
    options: pair.map(t => ({ title: `${squadShort(t.name)}, ${t.season}`, subtitle: '', val: t.pct, displayVal: fmt(t) })),
    correctIndex: w,
    explanation: `${squadShort(pair[w].name)} ${pair[w].season}: ${fmt(pair[w])}. ${squadShort(pair[1 - w].name)} ${pair[1 - w].season}: ${fmt(pair[1 - w])}.`
  };
}











// 9. Player "Blind Stat Sheet" Guessing (100% Sourced From Real Player Records)
// Guess the player from a stat card (all options the same gender).
function generateStatSheetGuessQuestion(players, rng) {
  if (!rng) rng = Math.random;
  const cands = familiarPool(players.filter(p => p.goalApps >= 3 && p.goals >= 2));
  if (cands.length < 4) return null;
  const fresh = cands.filter(p => !gameState.recentQuestionSignatures.includes(`ssg_${p.name}`));
  const target = (fresh.length ? fresh : cands)[Math.floor(rng() * (fresh.length || cands.length))];
  const same = cands.filter(p => p.gender === target.gender && p.name !== target.name);
  if (same.length < 3) return null;
  // Harder levels pick look-alike distractors (similar goal totals).
  const byCloseness = [...same].sort((a, b) => Math.abs(a.goals - target.goals) - Math.abs(b.goals - target.goals));
  const lvl = getLevel();
  const distractors = lvl === 'hard' ? byCloseness.slice(0, 3)
    : (lvl === 'medium' ? seededShuffle(byCloseness.slice(0, 8), rng).slice(0, 3) : seededShuffle(same, rng).slice(0, 3));
  const options = seededShuffle([target, ...distractors], rng);
  const goalSeasons = Object.keys(target.perSeason || {}).filter(s => target.perSeason[s].goalApps > 0).sort();
  const seasons = goalSeasons.length > 0 ? goalSeasons : [...target.seasons].sort();
  return {
    signature: `ssg_${target.name}`,
    type: 'stat_sheet_guess',
    category: 'Whose Record?',
    prompt: 'Whose BUCS record is this?',
    context: scopeText(target.gender, true),
    statCard: {
      kicker: 'BUCS record',
      goals: target.goals,
      appearances: target.goalApps,
      gpg: target.goalsPerAppearance.toFixed(2),
      seasons: seasons.length > 1 ? `${seasons[0]} to ${seasons[seasons.length - 1]}` : seasons[0],
      teams: target.teams.map(squadShort).join(', ')
    },
    options: options.map(p => ({ title: p.name, val: p.goals, displayVal: `${p.goals} goals · ${p.goalApps} games` })),
    correctIndex: options.indexOf(target),
    explanation: `${target.name}: ${target.goals} goals in ${target.goalApps} recorded games (${target.teams.map(squadShort).join(', ')}).`
  };
}

// Helper to retrieve official match appearances for a player in a specific squad (1s vs 2s)
function getPlayerSquadAppearances(p, squadKey) {
  const std = standardizeSquad(squadKey); // 'Open 1', 'Open 2', "Women's 1", or "Women's 2"
  
  if (p.squadAppearances && Object.keys(p.squadAppearances).length > 0) {
    if (std === 'Open 1') {
      if (p.squadAppearances['Open 1'] !== undefined) return p.squadAppearances['Open 1'];
      if (p.squadAppearances['Bristol Open 1'] !== undefined) return p.squadAppearances['Bristol Open 1'];
      if (p.squadAppearances["Bristol Men's 1"] !== undefined) return p.squadAppearances["Bristol Men's 1"];
      if (p.squadAppearances["Men's 1"] !== undefined) return p.squadAppearances["Men's 1"];
    }
    if (std === 'Open 2') {
      if (p.squadAppearances['Open 2'] !== undefined) return p.squadAppearances['Open 2'];
      if (p.squadAppearances['Bristol Open 2'] !== undefined) return p.squadAppearances['Bristol Open 2'];
      if (p.squadAppearances["Bristol Men's 2"] !== undefined) return p.squadAppearances["Bristol Men's 2"];
      if (p.squadAppearances["Men's 2"] !== undefined) return p.squadAppearances["Men's 2"];
    }
    if (std === "Women's 1") {
      if (p.squadAppearances['Female 1'] !== undefined) return p.squadAppearances['Female 1'];
      if (p.squadAppearances["Bristol Female 1"] !== undefined) return p.squadAppearances["Bristol Female 1"];
      if (p.squadAppearances["Women's 1"] !== undefined) return p.squadAppearances["Women's 1"];
      if (p.squadAppearances["Bristol Women's 1"] !== undefined) return p.squadAppearances["Bristol Women's 1"];
    }
    if (std === "Women's 2") {
      if (p.squadAppearances['Female 2'] !== undefined) return p.squadAppearances['Female 2'];
      if (p.squadAppearances["Bristol Female 2"] !== undefined) return p.squadAppearances["Bristol Female 2"];
      if (p.squadAppearances["Women's 2"] !== undefined) return p.squadAppearances["Women's 2"];
      if (p.squadAppearances["Bristol Women's 2"] !== undefined) return p.squadAppearances["Bristol Women's 2"];
    }
  }

  if (p.perSeason && Object.keys(p.perSeason).length > 0) {
    let count = 0;
    let hadPerSeason = false;
    for (const sStat of Object.values(p.perSeason)) {
      if (sStat.squadAppearances && Object.keys(sStat.squadAppearances).length > 0) {
        let sCount = 0;
        let sFound = false;
        for (const [sq, apps] of Object.entries(sStat.squadAppearances)) {
          if (standardizeSquad(sq) === std) {
            sCount = Math.max(sCount, apps);
            sFound = true;
          }
        }
        if (sFound) {
          count += sCount;
          hadPerSeason = true;
          continue;
        }
      }
      const stdTeams = (sStat.teams || []).map(standardizeSquad);
      const isTargetGender = (getSquadGender(std) === 'Female') ? (s => s === "Women's 1" || s === "Women's 2") : (s => s === 'Open 1' || s === 'Open 2');
      const squadsOfGender = stdTeams.filter(isTargetGender);
      if (squadsOfGender.length === 1 && squadsOfGender[0] === std) {
        count += (sStat.appearances || 0);
        hadPerSeason = true;
      }
    }
    if (hadPerSeason) return count;
  }

  const stdTeams = (p.teams || []).map(standardizeSquad);
  const otherSquad = (std === 'Open 1') ? 'Open 2' : ((std === 'Open 2') ? 'Open 1' : ((std === "Women's 1") ? "Women's 2" : "Women's 1"));
  if (stdTeams.includes(std) && !stdTeams.includes(otherSquad)) {
    return p.appearances || 0;
  }
  if (!stdTeams.includes(std)) {
    return 0;
  }

  return 0;
}

// Helper to retrieve official match appearances for a player in a SPECIFIC season for a specific squad
function getPlayerSeasonSquadAppearances(p, sKey, seasonName, stdSquad) {
  if (!p) return 0;
  const pName = (p.name || '').toLowerCase();
  if (!pName) return 0;

  // 1. Check SEASONS_DATA for this specific season key
  if (typeof SEASONS_DATA !== 'undefined' && SEASONS_DATA[sKey] && Array.isArray(SEASONS_DATA[sKey].players)) {
    const sp = SEASONS_DATA[sKey].players.find(x => x.name.toLowerCase() === pName);
    if (sp) {
      if (sp.squadAppearances && Object.keys(sp.squadAppearances).length > 0) {
        for (const [k, v] of Object.entries(sp.squadAppearances)) {
          if (standardizeSquad(k) === stdSquad) {
            return v;
          }
        }
      }
      const spTeams = (sp.teams || []).map(standardizeSquad);
      if (!spTeams.includes(stdSquad)) return 0;
      if (spTeams.length === 1 && spTeams[0] === stdSquad) return sp.appearances || 0;
    }
  }

  // 2. Check perSeason on the player object for this season
  if (p.perSeason && (p.perSeason[seasonName] || p.perSeason[sKey])) {
    const sStat = p.perSeason[seasonName] || p.perSeason[sKey];
    if (sStat.squadAppearances && Object.keys(sStat.squadAppearances).length > 0) {
      for (const [k, v] of Object.entries(sStat.squadAppearances)) {
        if (standardizeSquad(k) === stdSquad) {
          return v;
        }
      }
    }
    const sTeams = (sStat.teams || []).map(standardizeSquad);
    if (!sTeams.includes(stdSquad)) return 0;
    if (sTeams.length === 1 && sTeams[0] === stdSquad) return sStat.appearances || 0;
  }

  // 3. Fallback: check actual match rosters in MATCH_STATS for this specific team and season
  if (typeof MATCH_STATS !== 'undefined' && MATCH_STATS.matches) {
    let matchCount = 0;
    const seasonCode = (mSeason) => seasonFromShort(mSeason);
    MATCH_STATS.matches.forEach(m => {
      if (standardizeSquad(m.bristolTeam) === stdSquad && seasonCode(m.season) === seasonName) {
        if (m.roster && m.roster.some(r => (r.name || '').toLowerCase() === pName)) {
          matchCount++;
        }
      }
    });
    if (matchCount > 0) return matchCount;
  }

  return 0;
}

// 10. Squad Sorting Bins: Assign 4 players to the team they have played more games for
function generateSquadSortingQuestion(players, rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (!players || players.length < 4) return null;

  const earliest = getEarliestSeasonLabel(gameState.activeSeasons);

  let useOpen = true;
  if (isDaily) {
    if (category === 'mens') useOpen = true;
    else if (category === 'womens') useOpen = false;
    else useOpen = rng() < 0.5;
  } else {
    const hasOpen1 = squadMatchesActive('Open 1');
    const hasOpen2 = squadMatchesActive('Open 2');
    const hasFem1 = squadMatchesActive("Women's 1");
    const hasFem2 = squadMatchesActive("Women's 2");

    const canDoOpen = hasOpen1 && hasOpen2;
    const canDoFem = hasFem1 && hasFem2;

    if (!canDoOpen && !canDoFem) return null;
    if (canDoOpen && canDoFem) useOpen = rng() < 0.5;
    else useOpen = canDoOpen;
  }

  const squadA = useOpen ? "Bristol Open 1st Team" : "Bristol Women's 1st Team";
  const squadB = useOpen ? "Bristol Open 2nd Team" : "Bristol Women's 2nd Team";
  const squadKeyA = useOpen ? "Open 1" : "Women's 1";
  const squadKeyB = useOpen ? "Open 2" : "Women's 2";
  const targetGender = useOpen ? 'Open' : 'Female';

  const candidates = players.filter(p => p.gender === targetGender && (p.appearances || 0) >= 2);

  const poolA = [];
  const poolB = [];

  for (const p of candidates) {
    const appsA = getPlayerSquadAppearances(p, squadKeyA);
    const appsB = getPlayerSquadAppearances(p, squadKeyB);

    if (appsA === appsB || (appsA + appsB === 0)) continue;

    if (appsA > appsB) {
      poolA.push({
        player: p,
        squad: 'A',
        primarySquad: squadA,
        appsA: appsA,
        appsB: appsB,
        desc: `${appsA} cap${appsA === 1 ? '' : 's'} for 1st Team${appsB > 0 ? ` (${appsB} for 2nd Team)` : ''}`
      });
    } else {
      poolB.push({
        player: p,
        squad: 'B',
        primarySquad: squadB,
        appsA: appsA,
        appsB: appsB,
        desc: `${appsB} cap${appsB === 1 ? '' : 's'} for 2nd Team${appsA > 0 ? ` (${appsA} for 1st Team)` : ''}`
      });
    }
  }

  if ((poolA.length + poolB.length) < 4 || poolA.length === 0 || poolB.length === 0) {
    return null;
  }

  // Allow 3-1 splits (e.g. 3 in Team A & 1 in Team B, or 1 in Team A & 3 in Team B, or 2 & 2)
  const possibleSplits = [];
  if (poolA.length >= 2 && poolB.length >= 2) {
    possibleSplits.push({ a: 2, b: 2 });
    possibleSplits.push({ a: 2, b: 2 });
  }
  if (poolA.length >= 3 && poolB.length >= 1) {
    possibleSplits.push({ a: 3, b: 1 });
  }
  if (poolA.length >= 1 && poolB.length >= 3) {
    possibleSplits.push({ a: 1, b: 3 });
  }

  if (possibleSplits.length === 0) return null;

  const chosenSplit = possibleSplits[Math.floor(rng() * possibleSplits.length)];
  const shuffledA = seededShuffle(poolA, rng);
  const shuffledB = seededShuffle(poolB, rng);

  const selectedA = shuffledA.slice(0, chosenSplit.a);
  const selectedB = shuffledB.slice(0, chosenSplit.b);

  const combined = [...selectedA, ...selectedB];
  const chosenPlayers = seededShuffle(combined.map(item => ({
    name: toTitleCase(item.player.name),
    squad: item.squad,
    primarySquad: item.primarySquad,
    apps: item.squad === 'A' ? item.appsA : item.appsB,
    appsA: item.appsA,
    appsB: item.appsB,
    desc: item.desc
  })), rng);

  const sig = `sort_${chosenPlayers.map(p => p.name).sort().join('_')}`;
  if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) return null;

  const explA = selectedA.map(x => x.player.name).join(', ');
  const explB = selectedB.map(x => x.player.name).join(', ');

  return {
    signature: sig,
    type: 'squad_sorting',
    category: '1s or 2s?',
    prompt: `Did each player play more for the ${squadShort(squadKeyA)} or the ${squadShort(squadKeyB)}?`,
    context: `BUCS appearances ${seasonRangeLabel(gameState.activeSeasons)}`,
    squadA: squadA,
    squadB: squadB,
    players: chosenPlayers,
    explanation: `${squadShort(squadKeyA)}: ${explA}. ${squadShort(squadKeyB)}: ${explB}.`
  };
}

// 11. Precision Goal Slider (Hard Mode Expert Format: Single Campaign Season, ±1 Allowed)
function generatePrecisionSliderQuestion(players) {
  const candidates = [];
  players.forEach(p => {
    if (!p.perSeason) return;
    Object.keys(p.perSeason).forEach(s => {
      const sp = p.perSeason[s];
      if (sp.goals >= 3 && sp.goalApps >= 2) {
        candidates.push({ player: p, season: s, stats: sp });
      }
    });
  });

  if (candidates.length === 0) return null;

  const available = candidates.filter(c => !gameState.recentQuestionSignatures.includes(`slider_${c.player.name}_${c.season}`));
  const pool = available.length > 0 ? available : candidates;
  const choice = pool[Math.floor(Math.random() * pool.length)];
  const { player, season, stats } = choice;

  const teamSquad = (stats.teams && stats.teams[0]) ? stats.teams[0] : (player.teams[0] || "Bristol");
  const teamGames = getTeamGamesInSeason(season, teamSquad);
  const maxVal = Math.max(30, Math.ceil(stats.goals * 1.6));
  const defaultVal = Math.max(0, Math.round(stats.goals * 0.6) || 5);

  return {
    signature: `slider_${player.name}_${season}`,
    type: 'precision_slider',
    category: 'Single Campaign Goal Estimate',
    prompt: `Estimate ${toTitleCase(player.name)}'s goals in ${season}`,
    context: `${teamSquad} • ${stats.goalApps} games (team played ${teamGames}) • ±1 accepted`,
    player: player,
    season: season,
    actual: stats.goals,
    teamGames: teamGames,
    maxVal: maxVal,
    defaultVal: defaultVal,
    explanation: `${toTitleCase(player.name)} scored exactly ${stats.goals} goals in ${stats.goalApps} recorded games during the ${season} campaign (team played ${teamGames} games that season).`
  };
}

// 12. Historic Fixture Scoreline Builder (Hard Mode Expert Format: 4 Drag/Click Number Options)
function generateScoreBuilderQuestion(rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;

  let candidates = [];
  if (typeof MATCH_STATS !== 'undefined' && MATCH_STATS.matches && MATCH_STATS.matches.length > 0) {
    let sourceMatches = MATCH_STATS.matches;
    if (isDaily) {
      if (category === 'mens') {
        sourceMatches = sourceMatches.filter(m => (m.bristolTeam.toLowerCase().includes('open') || m.bristolTeam.toLowerCase().includes("men's")) && !m.bristolTeam.toLowerCase().includes("women"));
      } else if (category === 'womens') {
        sourceMatches = sourceMatches.filter(m => m.bristolTeam.toLowerCase().includes('women') || m.bristolTeam.toLowerCase().includes('female'));
      }
    } else {
      if (gameState.activeTeams && gameState.activeTeams.length > 0) {
        sourceMatches = sourceMatches.filter(m => squadMatchesActive(m.bristolTeam));
      }
      if (gameState.activeSeasons && gameState.activeSeasons.length > 0) {
        sourceMatches = sourceMatches.filter(m => gameState.activeSeasons.includes(seasonFromShort(m.season)));
      }
    }
    candidates = sourceMatches
      .filter(m => m.bristolScore != null && m.oppScore != null && m.score && m.opponent)
      .map(m => {
        const isAway = m.venue && m.venue.toLowerCase().includes('away');
        return {
          id: `sb_${m.date}_${(m.opponent || '').replace(/\s+/g, '_')}`,
          team: m.bristolTeam || "Bristol",
          date: m.date,
          opp: m.opponent,
          venue: isAway ? "Away" : "Home",
          bristolScore: m.bristolScore,
          oppScore: m.oppScore,
          result: m.bristolScore > m.oppScore ? "Win" : (m.bristolScore < m.oppScore ? "Loss" : "Draw")
        };
      });
  }

  if (candidates.length === 0) return null;

  const available = isDaily ? candidates : candidates.filter(m => !gameState.recentQuestionSignatures.includes(m.id));
  const pool = available.length > 0 ? available : candidates;
  const m = pool[Math.floor(rng() * pool.length)];

  // Create 4 unique number options: real Bristol, real Opp, + 2 close distractors
  const numSet = new Set([m.bristolScore, m.oppScore]);
  const offsets = [2, -2, 3, -3, 4, -4, 1, -1, 5, -5];
  for (const off of offsets) {
    if (numSet.size >= 4) break;
    const cand = m.bristolScore + off;
    if (cand >= 0 && !numSet.has(cand)) numSet.add(cand);
    if (numSet.size >= 4) break;
    const candOpp = m.oppScore + off;
    if (candOpp >= 0 && !numSet.has(candOpp)) numSet.add(candOpp);
  }
  let fall = 1;
  while (numSet.size < 4) {
    if (!numSet.has(fall)) numSet.add(fall);
    fall++;
  }

  const numberOptions = seededShuffle(Array.from(numSet), rng);

  return {
    signature: m.id,
    type: 'score_builder',
    category: 'Scoreline Builder',
    prompt: `What was the final score?`,
    context: `${squadShort(m.team)} ${m.venue === 'Away' ? 'at' : 'vs'} ${oppShort(m.opp)} · ${formatFixtureDate(m.date)}`,
    match: m,
    numberOptions: numberOptions,
    explanation: `The official result was ${m.team} ${m.bristolScore} - ${m.oppScore} ${m.opp} (${m.result}).`
  };
}

// --------------------------------------------------------------------------
// NEW QUESTION TYPES: The Missing Starter, Dual Citizen, Over/Under Goals
// --------------------------------------------------------------------------

// 1. The Missing Starter (Scoresheet Table Deduction)
function generateMissingStarterQuestion(rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (typeof MATCH_STATS === 'undefined' || !MATCH_STATS.matches || MATCH_STATS.matches.length === 0) return null;

  let candidateMatches = MATCH_STATS.matches.filter(m => {
    if (!m.roster || !Array.isArray(m.roster) || !m.scorersRecorded) return false;
    // Must have at least 2 goalscorers with >= 1 goal
    const scorers = m.roster.filter(p => p && p.goals >= 1);
    return scorers.length >= 2;
  });

  if (isDaily && category === 'womens') {
    candidateMatches = candidateMatches.filter(m => (m.bristolTeam.toLowerCase().includes('women') || m.bristolTeam.toLowerCase().includes('female')));
  } else if (isDaily && category === 'mens') {
    candidateMatches = candidateMatches.filter(m => (m.bristolTeam.toLowerCase().includes('open') || m.bristolTeam.toLowerCase().includes("men's")) && !m.bristolTeam.toLowerCase().includes("women"));
  } else if (!isDaily) {
    if (gameState.activeTeams && gameState.activeTeams.length > 0) {
      candidateMatches = candidateMatches.filter(m => squadMatchesActive(m.bristolTeam));
    }
    if (gameState.activeSeasons && gameState.activeSeasons.length > 0) {
      candidateMatches = candidateMatches.filter(m => {
        const fullSeason = seasonFromShort(m.season);
        return gameState.activeSeasons.includes(fullSeason);
      });
    }
  }

  if (candidateMatches.length === 0) return null;

  function tryBuildQuestion(m, checkRecentSig = true) {
    const stdSquad = standardizeSquad(m.bristolTeam);
    const seasonName = seasonFromShort(m.season);
    const sKey = (typeof seasonKeyMap !== 'undefined' && seasonKeyMap[seasonName]) ? seasonKeyMap[seasonName] : seasonName;

    // Build the pool of players who played at least one game for this team that season
    const poolMap = new Map();
    if (typeof SEASONS_DATA !== 'undefined' && SEASONS_DATA[sKey] && Array.isArray(SEASONS_DATA[sKey].players)) {
      SEASONS_DATA[sKey].players.forEach(p => {
        const apps = getPlayerSeasonSquadAppearances(p, sKey, seasonName, stdSquad);
        if (apps >= 1) {
          poolMap.set(p.name.toLowerCase(), { name: p.name, appearances: apps, goals: p.goals || 0 });
        }
      });
    }
    (gameState.filteredPlayers || []).forEach(p => {
      const apps = getPlayerSeasonSquadAppearances(p, sKey, seasonName, stdSquad);
      if (apps >= 1 && !poolMap.has(p.name.toLowerCase())) {
        poolMap.set(p.name.toLowerCase(), { name: p.name, appearances: apps, goals: p.goals || 0 });
      }
    });

    // Also include players from the match roster
    if (m.roster && Array.isArray(m.roster)) {
      m.roster.forEach(p => {
        if (p && p.name && !poolMap.has(p.name.toLowerCase())) {
          poolMap.set(p.name.toLowerCase(), { name: p.name, appearances: 1, goals: p.goals || 0 });
        }
      });
    }

    // Backfill from other candidate matches for this squad
    if (poolMap.size < 4) {
      candidateMatches.forEach(otherM => {
        if (standardizeSquad(otherM.bristolTeam) === stdSquad && otherM.roster) {
          otherM.roster.forEach(p => {
            if (p && p.name && !poolMap.has(p.name.toLowerCase())) {
              poolMap.set(p.name.toLowerCase(), { name: p.name, appearances: 1, goals: p.goals || 0 });
            }
          });
        }
      });
    }

    if (poolMap.size < 4) return null;

    // Players with a goal that game, sorted descending by goals
    const matchScorers = m.roster.filter(p => p && p.goals >= 1).sort((a, b) => b.goals - a.goals);
    if (matchScorers.length < 2) return null;

    // Pick one random scorer to be missing
    const missingIdx = Math.floor(rng() * matchScorers.length);
    const target = matchScorers[missingIdx];
    if (!target || !target.name) return null;
    const targetGoals = target.goals;

    const sig = `miss_scorer_${m.date}_${(m.opponent || '').replace(/\s+/g, '_')}_${target.name.toLowerCase()}`;
    if (checkRecentSig && !isDaily && gameState.recentQuestionSignatures.includes(sig)) return null;

    const matchScorerNames = new Set(matchScorers.map(sc => sc.name.toLowerCase()));
    let eligibleDistractors = Array.from(poolMap.values()).filter(cand => {
      const candName = cand.name.toLowerCase();
      if (candName === target.name.toLowerCase()) return false;
      if (matchScorerNames.has(candName)) return false;

      // Check if they played in this match
      const inMatch = m.roster.find(r => r.name.toLowerCase() === candName);
      if (inMatch) {
        if (inMatch.goals === targetGoals || inMatch.goals > 0) return false;
      }
      return true;
    });

    // Backfill distractors from gameState.filteredPlayers if needed
    if (eligibleDistractors.length < 3 && gameState.filteredPlayers) {
      for (const fp of gameState.filteredPlayers) {
        const fpName = (fp.name || '').toLowerCase();
        if (fpName === target.name.toLowerCase()) continue;
        if (matchScorerNames.has(fpName)) continue;
        if (!eligibleDistractors.some(d => d.name.toLowerCase() === fpName)) {
          eligibleDistractors.push({ name: fp.name, appearances: fp.appearances || 1, goals: fp.goals || 0 });
        }
        if (eligibleDistractors.length >= 3) break;
      }
    }

    if (eligibleDistractors.length < 3) return null;

    // Pick 3 distractors
    const chosenDistractors = seededShuffle(eligibleDistractors, rng).slice(0, 3);

    // Prepare table rows: players with a goal that game, with the target replaced by mystery scorer
    const tableRows = matchScorers.map((sc, idx) => ({
      isMissing: idx === missingIdx,
      name: idx === missingIdx ? `? Mystery Scorer` : toTitleCase(sc.name),
      goals: sc.goals
    }));

    const rawOptions = [
      {
        name: target.name,
        isCorrect: true,
        displayVal: `Scored ${target.goals} goal${target.goals === 1 ? '' : 's'} in this match`
      },
      ...chosenDistractors.map(d => {
        const inMatch = m.roster.find(r => r.name.toLowerCase() === d.name.toLowerCase());
        const display = inMatch
          ? (inMatch.goals > 0 ? `Scored ${inMatch.goals} goal${inMatch.goals === 1 ? '' : 's'} in this match` : `Played in match (0 goals scored)`)
          : `Squad member in ${seasonName} (Did not play in match)`;
        return {
          name: d.name,
          isCorrect: false,
          displayVal: display
        };
      })
    ];

    const options = seededShuffle(rawOptions, rng).map(opt => ({
      title: toTitleCase(opt.name),
      val: opt.isCorrect ? 1 : 0,
      displayVal: opt.displayVal
    }));

    const correctIdx = options.findIndex(opt => opt.val === 1);
    const dateStr = m.formattedDate || m.date;
    const scoreStr = m.score || `${m.bristolScore} - ${m.oppScore}`;

    return {
      signature: sig,
      type: 'missing_starter',
      category: 'Mystery Player',
      prompt: `Who is the mystery scorer (${targetGoals} goal${targetGoals === 1 ? '' : 's'})?`,
      context: `${squadShort(m.bristolTeam)} ${m.isHome ? 'vs' : 'at'} ${oppShort(m.opponent)} · ${dateStr} · Bristol ${m.result === 'W' ? 'won' : (m.result === 'D' ? 'drew' : 'lost')} ${scoreStr}`,
      matchContext: `${m.bristolTeam || "Bristol"} vs ${m.opponent} (${scoreStr})`,
      tableRows: tableRows,
      targetName: toTitleCase(target.name),
      options: options,
      correctIndex: correctIdx,
      explanation: `${toTitleCase(target.name)} scored ${targetGoals} goal${targetGoals === 1 ? '' : 's'} for ${m.bristolTeam} vs ${m.opponent} on ${dateStr}.`
    };
  }

  const shuffledMatches = seededShuffle(candidateMatches, rng);

  // Pass 1: Try with recent signature check
  for (const m of shuffledMatches) {
    const q = tryBuildQuestion(m, true);
    if (q) return q;
  }

  // Pass 2: Retry without signature check so question type never fails
  for (const m of shuffledMatches) {
    const q = tryBuildQuestion(m, false);
    if (q) return q;
  }

  return null;
}

// 2. Dual Citizen (1s & 2s Crossover Players)
function generateDualCitizenQuestion(players, rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (!players || players.length < 4) return null;

  let targetGender = 'Open';
  if (isDaily) {
    targetGender = category === 'womens' ? 'Female' : (category === 'mens' ? 'Open' : (rng() < 0.5 ? 'Open' : 'Female'));
  } else {
    const canDoOpen = squadMatchesActive('Open 1') && squadMatchesActive('Open 2');
    const canDoFem = squadMatchesActive("Women's 1") && squadMatchesActive("Women's 2");
    if (!canDoOpen && !canDoFem) return null;
    if (canDoOpen && canDoFem) targetGender = rng() < 0.5 ? 'Open' : 'Female';
    else targetGender = canDoOpen ? 'Open' : 'Female';
  }

  const team1Key = targetGender === 'Female' ? "Women's 1" : "Open 1";
  const team2Key = targetGender === 'Female' ? "Women's 2" : "Open 2";
  const team1Name = targetGender === 'Female' ? "Bristol Women's 1st Team" : "Bristol Open 1st Team";
  const team2Name = targetGender === 'Female' ? "Bristol Women's 2nd Team" : "Bristol Open 2nd Team";

  const candidates = players.filter(p => p.gender === targetGender);

  const dualCitizens = [];
  const singleSquadPlayers = [];

  candidates.forEach(p => {
    let apps1 = getPlayerSquadAppearances(p, team1Key);
    let apps2 = getPlayerSquadAppearances(p, team2Key);

    const stdTeams = (p.teams || []).map(standardizeSquad);
    const hasBothTeams = stdTeams.includes(team1Key) && stdTeams.includes(team2Key);

    if (hasBothTeams) {
      if (apps1 === 0 && apps2 > 0) apps1 = Math.max(1, (p.appearances || 0) - apps2);
      else if (apps2 === 0 && apps1 > 0) apps2 = Math.max(1, (p.appearances || 0) - apps1);
      else if (apps1 === 0 && apps2 === 0) {
        apps1 = Math.floor((p.appearances || 2) / 2);
        apps2 = Math.max(1, (p.appearances || 2) - apps1);
      }
      dualCitizens.push({ player: p, apps1, apps2, total: apps1 + apps2 });
    } else if (apps1 > 0 && apps2 > 0) {
      dualCitizens.push({ player: p, apps1, apps2, total: apps1 + apps2 });
    } else if (apps1 > 0 || apps2 > 0) {
      singleSquadPlayers.push({ player: p, apps1, apps2 });
    }
  });

  if (dualCitizens.length === 0) return null;

  const canDoQuad = dualCitizens.length >= 1 && singleSquadPlayers.length >= 3;
  const canDo1v1 = dualCitizens.some(d => d.apps1 !== d.apps2);

  const choose1v1 = canDo1v1 && (!canDoQuad || rng() < 0.5);

  if (choose1v1) {
    const eligible1v1 = seededShuffle(dualCitizens.filter(d => d.apps1 !== d.apps2), rng);
    for (const d of eligible1v1) {
      const sig = `dual_1v1_${d.player.name}`;
      if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

      const winner = d.apps1 > d.apps2 ? 0 : 1;
      const options = [
        {
          title: team1Name,
          subtitle: `Bristol 1st Team`,
          val: d.apps1,
          displayVal: `${d.apps1} cap${d.apps1 === 1 ? '' : 's'}`
        },
        {
          title: team2Name,
          subtitle: `Bristol 2nd Team`,
          val: d.apps2,
          displayVal: `${d.apps2} cap${d.apps2 === 1 ? '' : 's'}`
        }
      ];

      return {
        signature: sig,
        type: 'head_to_head',
        category: 'Dual Citizen',
        prompt: `Has ${d.player.name} played more for the 1s or 2s?`,
        context: `Career BUCS appearances`,
        options: options,
        correctIndex: winner,
        explanation: `${d.player.name} recorded ${d.apps1} caps for the 1st Team and ${d.apps2} caps for the 2nd Team.`
      };
    }
  }

  if (canDoQuad) {
    const shuffledDual = seededShuffle(dualCitizens, rng);
    for (const target of shuffledDual) {
      const sig = `dual_quad_${target.player.name}`;
      if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

      const distractors = seededShuffle(singleSquadPlayers, rng).slice(0, 3);
      if (distractors.length < 3) continue;

      const rawOptions = [
        {
          title: toTitleCase(target.player.name),
          val: 1,
          displayVal: `Represented both squads (${target.apps1} caps for 1s, ${target.apps2} caps for 2s)`
        },
        ...distractors.map(d => ({
          title: toTitleCase(d.player.name),
          val: 0,
          displayVal: d.apps1 > 0 ? `Only represented 1st Team (${d.apps1} caps)` : `Only represented 2nd Team (${d.apps2} caps)`
        }))
      ];

      const options = seededShuffle(rawOptions, rng);
      const correctIdx = options.findIndex(opt => opt.val === 1);

      return {
        signature: sig,
        type: 'quad_choice',
        category: 'Dual Citizen',
        prompt: `Who has played for both the 1s and 2s?`,
        context: `Played for both 1s & 2s`,
        options: options,
        correctIndex: correctIdx,
        explanation: `${target.player.name} played for both squads: ${target.apps1} appearance${target.apps1 === 1 ? '' : 's'} for the 1st Team and ${target.apps2} for the 2nd Team.`
      };
    }
  }

  return null;
}

// 3. Over / Under: Player Goals in a Season
function generateOverUnderSeasonGoalsQuestion(players, rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (!players || players.length === 0) return null;

  const allSeasons = GOAL_SEASONS;
  const candidateSeasons = levelSeasons(isDaily ? allSeasons : activeGoalSeasons());
  if (candidateSeasons.length === 0) return null;

  const seasonCandidates = [];
  familiarPool(players).forEach(p => {
    if (isDaily) {
      if (category === 'mens' && p.gender !== 'Open') return;
      if (category === 'womens' && p.gender !== 'Female') return;
    }
    if (!p.perSeason) return;
    candidateSeasons.forEach(sName => {
      const sStat = p.perSeason[sName];
      if (sStat && sStat.goals >= 2 && sStat.goalApps >= 2) {
        seasonCandidates.push({
          player: p,
          season: sName,
          goals: sStat.goals,
          appearances: sStat.goalApps,
          teams: sStat.teams && sStat.teams.length > 0 ? sStat.teams : p.teams
        });
      }
    });
  });

  if (seasonCandidates.length === 0) return null;
  const shuffled = seededShuffle(seasonCandidates, rng);

  for (const item of shuffled) {
    const p = item.player;
    const actualGoals = item.goals;
    const sig = `ou_season_${p.name}_${item.season}`;
    if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

    const wantOver = rng() < 0.5;
    let line = 0.5;

    if (wantOver) {
      const maxOff = Math.min(4, actualGoals - 1);
      const off = Math.max(1, Math.floor(rng() * maxOff) + 1);
      line = actualGoals - off - 0.5;
      if (line < 0.5) line = 0.5;
    } else {
      const off = Math.floor(rng() * 3) + 1;
      line = actualGoals + off + 0.5;
    }

    if (line === actualGoals) line += 0.5;
    const isOver = actualGoals > line;
    const correctIdx = isOver ? 0 : 1;

    return {
      signature: sig,
      type: 'head_to_head',
      category: 'Over / Under: Season Goals',
      prompt: `${toTitleCase(p.name)} in ${item.season.slice(2)}: over or under ${line} goals?`,
      context: `${item.teams.map(squadShort).join(', ')} · ${item.appearances} BUCS games in ${item.season}`,
      options: [
        {
          title: `OVER ${line}`,
          subtitle: `More than ${line} goals in ${item.season}`,
          val: 'OVER',
          displayVal: isOver ? `${actualGoals} goal${actualGoals === 1 ? '' : 's'}` : ''
        },
        {
          title: `UNDER ${line}`,
          subtitle: `Fewer than ${line} goals in ${item.season}`,
          val: 'UNDER',
          displayVal: !isOver ? `${actualGoals} goal${actualGoals === 1 ? '' : 's'}` : ''
        }
      ],
      correctIndex: correctIdx,
      explanation: `${toTitleCase(p.name)} scored ${actualGoals} goal${actualGoals === 1 ? '' : 's'} in ${item.season} (${item.appearances} appearances) — ${isOver ? 'OVER' : 'UNDER'} the line of ${line}.`
    };
  }
  return null;
}

// 4. Over / Under: Player Goals in a Game
function generateOverUnderGameGoalsQuestion(rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (typeof MATCH_STATS === 'undefined' || !MATCH_STATS.matches || MATCH_STATS.matches.length === 0) return null;

  let candidateMatches = MATCH_STATS.matches.filter(m => m.scorersRecorded);
  if (isDaily && category === 'womens') {
    candidateMatches = candidateMatches.filter(m => m.gender === 'Female');
  }
  if (isDaily && category === 'mens') {
    candidateMatches = candidateMatches.filter(m => (m.bristolTeam.toLowerCase().includes('open') || m.bristolTeam.toLowerCase().includes("men's")) && !m.bristolTeam.toLowerCase().includes("women"));
  } else if (!isDaily) {
    if (gameState.activeTeams && gameState.activeTeams.length > 0) {
      candidateMatches = candidateMatches.filter(m => squadMatchesActive(m.bristolTeam));
    }
    if (gameState.activeSeasons && gameState.activeSeasons.length > 0) {
      candidateMatches = candidateMatches.filter(m => {
        const fullSeason = seasonFromShort(m.season);
        return gameState.activeSeasons.includes(fullSeason);
      });
    }
  }

  const matchesWithScorers = [];
  candidateMatches.forEach(m => {
    if (!m || !m.roster || !Array.isArray(m.roster) || m.roster.length === 0) return;
    const scorers = m.roster.filter(p => p && p.goals >= 1);
    scorers.forEach(sc => {
      matchesWithScorers.push({ match: m, player: sc });
    });
  });

  if (matchesWithScorers.length === 0) return null;
  const shuffled = seededShuffle(matchesWithScorers, rng);

  for (const item of shuffled) {
    const m = item.match;
    const p = item.player;
    if (!p || p.goals == null) continue;
    const actualGoals = p.goals;

    const sig = `ou_game_${p.name}_${m.date}_${(m.opponent || '').replace(/\s+/g, '_')}`;
    if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

    const wantOver = rng() < 0.5;
    let line = 0.5;

    if (actualGoals === 1) {
      line = wantOver ? 0.5 : 1.5;
    } else {
      if (wantOver) {
        const off = Math.max(1, Math.floor(rng() * Math.min(2, actualGoals - 1)) + 1);
        line = actualGoals - off - 0.5;
        if (line < 0.5) line = 0.5;
      } else {
        const off = Math.floor(rng() * 2) + 1;
        line = actualGoals + off + 0.5;
      }
    }

    if (line === actualGoals) line += 0.5;
    const isOver = actualGoals > line;
    const correctIdx = isOver ? 0 : 1;
    const dateStr = m.formattedDate || m.date;

    return {
      signature: sig,
      type: 'head_to_head',
      category: 'Over / Under: Match Goals',
      prompt: `${p.name} ${m.isHome ? 'vs' : 'at'} ${oppShort(m.opponent)} on ${dateStr}: over or under ${line} goals?`,
      context: `Bristol ${m.result === 'W' ? 'won' : (m.result === 'D' ? 'drew' : 'lost')} ${m.score}`,
      options: [
        {
          title: `OVER ${line}`,
          subtitle: `More than ${line} goals in this fixture`,
          val: 'OVER',
          displayVal: isOver ? `${actualGoals} goal${actualGoals === 1 ? '' : 's'}` : ''
        },
        {
          title: `UNDER ${line}`,
          subtitle: `Fewer than ${line} goals in this fixture`,
          val: 'UNDER',
          displayVal: !isOver ? `${actualGoals} goal${actualGoals === 1 ? '' : 's'}` : ''
        }
      ],
      correctIndex: correctIdx,
      explanation: `${toTitleCase(p.name)} scored ${actualGoals} goal${actualGoals === 1 ? '' : 's'} vs ${m.opponent} on ${dateStr} — ${isOver ? 'OVER' : 'UNDER'} the line of ${line}.`
    };
  }
  return null;
}

// Master Dispatcher (Includes 20% Sliding Card Priority, Expert Logic & Anti-Repeat Buffer)
// Dispatcher: picks a random allowed question type that can be generated with the current settings.
function getNextQuestion() {
  if (gameState.gameMode === 'daily' || gameState.gameMode === 'challenge') {
    const dailyQ = gameState.dailyState.questions[gameState.dailyState.questionIndex];
    if (dailyQ) return dailyQ;
  }
  const players = gameState.filteredPlayers;
  const isHard = getLevel() === 'hard' || gameState.difficulty === 'hard';
  const expert = ['precision_slider', 'score_builder'];
  const allowed = gameState.allowedQTypes.filter(t => !expert.includes(t) || isHard);

  // Expert formats appear as the question guarding an extra life, or every 4th question on Hard.
  const bossTime = isHard && ((gameState.gameMode === 'milestones' && gameState.milestoneState.intervalProgress === gameState.milestoneState.intervalLength - 1) ||
    (gameState.currentStreak > 0 && gameState.currentStreak % 4 === 0));
  const bossPool = allowed.filter(t => expert.includes(t));
  if (bossTime && bossPool.length) {
    const t = bossPool[Math.floor(Math.random() * bossPool.length)];
    const q = t === 'precision_slider' ? generatePrecisionSliderQuestion(players) : generateScoreBuilderQuestion();
    if (q) { recordQuestionSignature(q.signature); return q; }
  }

  const gens = {
    head_to_head: () => generateHeadToHeadQuestion(players),
    game_top_scorer: () => generateGameTopScorerQuestion(),
    higher_peak_season: () => generateHigherPeakSeasonQuestion(players),
    single_game_peak: () => generateSingleGamePeakQuestion(),
    squad_season_top_scorer: () => generateSquadSeasonTopScorerQuestion(),
    squad_season_highest_gpg: () => generateSquadSeasonHighestGpgQuestion(),
    efficiency_benchmark: () => generateEfficiencyBenchmarkQuestion(players),
    fixture_high_scorer: () => generateFixtureHighScorerQuestion(),
    total_caps_comparison: () => generateTotalCapsQuestion(players),
    century_milestone_race: () => generateCenturyMilestoneRaceQuestion(players),
    season_scoring_jump: () => generateSeasonScoringJumpQuestion(players),
    stat_sheet_guess: () => generateStatSheetGuessQuestion(players),
    squad_sorting: () => generateSquadSortingQuestion(players),
    ordering: () => generateOrderingQuestion(players),
    group_combined: () => generateGroupCombinedQuestion(players),
    dynamic_duos: () => generateDynamicDuosQuestion(),
    season_peak: () => generateSeasonPeakQuestion(players),
    match_trivia: () => generateMatchTriviaQuestion(),
    team_goal_differential: () => generateTeamGoalDifferentialQuestion(),
    team_opponent: () => generateTeamRecordQuestion(),
    squad_season_winrate: () => generateSquadSeasonWinRateQuestion(gameState.filteredTeams),
    precision_slider: () => generatePrecisionSliderQuestion(players),
    score_builder: () => generateScoreBuilderQuestion(),
    missing_starter: () => generateMissingStarterQuestion(),
    dual_citizen: () => generateDualCitizenQuestion(players),
    over_under_season_goals: () => generateOverUnderSeasonGoalsQuestion(players),
    over_under_game_goals: () => generateOverUnderGameGoalsQuestion()
  };
  for (const t of seededShuffle(allowed, Math.random)) {
    const q = gens[t] ? gens[t]() : null;
    if (q) { recordQuestionSignature(q.signature); return q; }
  }
  const fallback = generateHeadToHeadQuestion(players) || generateTotalCapsQuestion(players);
  if (fallback) recordQuestionSignature(fallback.signature);
  return fallback;
}

function recordQuestionSignature(sig) {
  if (!sig || gameState.gameMode === 'daily' || gameState.gameMode === 'challenge') return;
  gameState.recentQuestionSignatures.push(sig);
  if (gameState.recentQuestionSignatures.length > MAX_RECENT_SIGNATURES) {
    gameState.recentQuestionSignatures.shift();
  }
}

// --------------------------------------------------------------------------
// LIVES & MILESTONE TRACKER RENDERING
// --------------------------------------------------------------------------

function renderHearts() {
  const container = document.getElementById('heartsRow');
  if (!container) return;
  container.innerHTML = '';

  const heartSvg = (isBroken = false, isEarned = false) => `
    <svg class="heart-icon ${isBroken ? 'breaking' : ''} ${isEarned ? 'earned' : ''}" viewBox="0 0 24 24" aria-label="Heart Life">
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
    </svg>
  `;

  for (let i = 0; i < gameState.lives; i++) {
    const isNewest = (gameState.milestoneState.justEarnedHeart && i === gameState.lives - 1);
    container.insertAdjacentHTML('beforeend', heartSvg(false, isNewest));
  }

  gameState.milestoneState.justEarnedHeart = false;
}

function animateHeartBreak(callback) {
  const container = document.getElementById('heartsRow');
  if (!container) {
    if (callback) callback();
    return;
  }
  const hearts = container.querySelectorAll('.heart-icon');
  if (hearts.length > 0) {
    const lastHeart = hearts[hearts.length - 1];
    lastHeart.classList.add('breaking');
    setTimeout(() => {
      if (callback) callback();
    }, 600);
  } else {
    if (callback) callback();
  }
}

// Large Connected Milestone Tracker: [1] — [2] — [3] — [♥] — [4]
function renderMilestoneTrack() {
  const section = document.getElementById('milestoneTrackSection');
  if (!section) return;

  if (gameState.gameMode !== 'milestones') {
    section.style.display = 'none';
    return;
  }

  section.style.display = 'flex';

  const m = gameState.milestoneState;
  const remaining = m.intervalLength - m.intervalProgress;
  const subEl = document.getElementById('milestoneDistanceSub');
  if (subEl) {
    subEl.textContent = `${remaining} question${remaining > 1 ? 's' : ''} until next extra life`;
  }

  const container = document.getElementById('milestoneTrackContainer');
  container.innerHTML = '';

  const heartBoxSvg = `
    <svg viewBox="0 0 24 24">
      <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"/>
    </svg>
  `;

  // Construct nodes: [start] through [start + length - 1], then [♥], then [start + length]
  const startQ = m.intervalStartQuestion;
  const length = m.intervalLength;
  const currentPos = m.intervalProgress; // 0-based in current interval

  for (let i = 0; i < length; i++) {
    const qNum = startQ + i;
    const isCompleted = i < currentPos;
    const isCurrent = i === currentPos;
    const isUpcoming = i > currentPos;

    let boxClass = 'track-box';
    if (isCompleted) boxClass += ' completed';
    else if (isCurrent) boxClass += ' current';
    else boxClass += ' upcoming';

    const node = document.createElement('div');
    node.className = 'track-node';
    node.innerHTML = `
      <div class="${boxClass}" title="Question ${qNum}">${qNum}</div>
      <div class="track-connector-line ${isCompleted ? '' : 'upcoming'}"></div>
    `;
    container.appendChild(node);
  }

  // Heart Node
  const heartNode = document.createElement('div');
  heartNode.className = 'track-node';
  const heartCurrent = (currentPos === length - 1); // approaching heart
  heartNode.innerHTML = `
    <div class="track-box heart-node ${heartCurrent ? 'current' : 'upcoming'}" title="Extra Life Reward">
      ${heartBoxSvg}
    </div>
    <div class="track-connector-line upcoming"></div>
  `;
  container.appendChild(heartNode);

  // Next Interval Starting Node (e.g. 4)
  const nextQNum = startQ + length;
  const nextNode = document.createElement('div');
  nextNode.className = 'track-node';
  nextNode.innerHTML = `
    <div class="track-box upcoming" title="Next Tier">${nextQNum}</div>
  `;
  container.appendChild(nextNode);
}

// --------------------------------------------------------------------------
// UI RENDERERS & EVENT HANDLERS
// --------------------------------------------------------------------------

function loadQuestion() {
  gameState.isAnswered = false;

  const feedbackInline = document.getElementById('feedbackInline');
  const headline = document.getElementById('feedbackHeadline');
  const text = document.getElementById('feedbackText');
  const summary = document.getElementById('summaryPanel');
  const actionControlBar = document.getElementById('actionControlBar');
  const mainBtn = document.getElementById('mainActionBtn');

  if (feedbackInline) feedbackInline.style.display = 'none';
  if (headline) {
    headline.textContent = '';
    headline.className = 'feedback-badge';
  }
  if (text) text.textContent = '';
  if (summary) {
    summary.classList.remove('endless-summary', 'challenge-summary');
    summary.style.display = 'none';
  }
  if (actionControlBar) actionControlBar.style.display = 'flex'; // Ensure action bar is visible
  updateSettingsVisibility();

  const streakLabelEl = document.querySelector('.streak-label');
  const hudStreakEl = document.getElementById('hudStreak');

  if (gameState.gameMode === 'daily' || gameState.gameMode === 'challenge') {
    if (streakLabelEl) streakLabelEl.textContent = 'Score';
    const dStrip = document.getElementById('dailyTimerStrip');
    const mSection = document.getElementById('milestoneTrackSection');
    const lContainer = document.getElementById('livesContainer');
    if (dStrip) dStrip.style.display = 'flex';
    if (mSection) mSection.style.display = 'none';
    if (lContainer) lContainer.style.display = 'none';

    const qNum = (gameState.dailyState && gameState.dailyState.questionIndex != null) ? (gameState.dailyState.questionIndex + 1) : 1;
    const totalQ = (gameState.dailyState && gameState.dailyState.totalQuestions) ? gameState.dailyState.totalQuestions : 5;
    const curScore = (gameState.dailyState && gameState.dailyState.score != null) ? gameState.dailyState.score : 0;
    const progressEl = document.getElementById('dailyQuestionProgress');
    if (gameState.gameMode === 'challenge') {
      const codeDisp = (gameState.dailyState && gameState.dailyState.challengeCode) ? gameState.dailyState.challengeCode : '';
      if (progressEl) progressEl.textContent = `Man Up ${codeDisp} • Q${qNum} of ${totalQ}`;
    } else {
      const cat = gameState.dailyCategory || 'mixed';
      const catName = cat === 'mens' ? "Men's" : (cat === 'womens' ? "Women's" : "Mixed");
      if (progressEl) progressEl.textContent = `${catName} Daily • Q${qNum} of ${totalQ}`;
    }
    if (hudStreakEl) hudStreakEl.textContent = `${curScore} pts`;

    gameState.questionStartTime = Date.now();
    if (gameState.dailyTimerInterval) clearInterval(gameState.dailyTimerInterval);
    gameState.dailyTimerInterval = setInterval(() => {
      const elapsed = Math.max(0, (Date.now() - gameState.questionStartTime) / 1000);
      const curPts = elapsed >= 30 ? 50 : Math.max(50, Math.round(100 - (elapsed / 30) * 50));
      const tVal = document.getElementById('dailyTimerVal');
      const pVal = document.getElementById('dailyPointsVal');
      if (tVal) tVal.textContent = `${elapsed.toFixed(1)}s`;
      if (pVal) pVal.textContent = `${curPts} pts`;
    }, 100);
  } else {
    if (streakLabelEl) streakLabelEl.textContent = 'Streak';
    if (hudStreakEl) hudStreakEl.textContent = gameState.currentStreak;
    const dStrip = document.getElementById('dailyTimerStrip');
    if (dStrip) dStrip.style.display = 'none';
    const lContainer = document.getElementById('livesContainer');
    if (lContainer) lContainer.style.display = 'flex';
    renderHearts();
    renderMilestoneTrack();
  }

  const promptSection = document.querySelector('#gameplayContainer .prompt-section');
  if (promptSection) promptSection.style.display = '';
  const arena = document.getElementById('interactionArena');
  if (arena) arena.style.display = '';

  const q = getNextQuestion();
  if (!q) {
    document.getElementById('questionPrompt').textContent = 'No questions fit these settings';
    document.getElementById('questionDetail').textContent = 'Turn on more teams, seasons or question types in Settings.';
    if (arena) arena.innerHTML = '';
    if (mainBtn) { mainBtn.style.display = 'inline-flex'; mainBtn.disabled = false; mainBtn.textContent = 'Main Menu'; mainBtn.onclick = returnToHome; }
    return;
  }
  gameState.currentQuestion = q;

  const catEl = document.getElementById('hudCategory');
  if (catEl) catEl.textContent = q.category;
  if (gameState.gameMode !== 'daily' && gameState.gameMode !== 'challenge') {
    const streakEl = document.getElementById('hudStreak');
    if (streakEl) streakEl.textContent = gameState.currentStreak;
  }
  document.getElementById('questionPrompt').textContent = q.prompt;
  document.getElementById('questionDetail').textContent = q.context;

  arena.innerHTML = '';
  arena.classList.remove('revealed');

  if (q.type === 'ordering') {
    renderOrdering(q, arena);
    if (mainBtn) {
      mainBtn.style.display = 'inline-flex';
      mainBtn.disabled = false;
      mainBtn.textContent = 'Submit Order';
      mainBtn.onclick = submitOrder;
      mainBtn.classList.remove('next-mode');
    }
  } else if (q.type === 'squad_sorting') {
    renderSquadSorting(q, arena);
    if (mainBtn) {
      mainBtn.style.display = 'inline-flex';
      mainBtn.disabled = false;
      mainBtn.textContent = 'Submit Allocation';
      mainBtn.onclick = submitSquadSorting;
      mainBtn.classList.remove('next-mode');
    }
  } else if (q.type === 'precision_slider') {
    renderPrecisionSlider(q, arena);
    if (mainBtn) {
      mainBtn.style.display = 'inline-flex';
      mainBtn.disabled = false;
      mainBtn.textContent = 'Submit Estimate';
      mainBtn.onclick = submitPrecisionSlider;
      mainBtn.classList.remove('next-mode');
    }
  } else if (q.type === 'score_builder') {
    renderScoreBuilder(q, arena);
    if (mainBtn) {
      mainBtn.style.display = 'inline-flex';
      mainBtn.disabled = false;
      mainBtn.textContent = 'Submit Score';
      mainBtn.onclick = submitScoreBuilder;
      mainBtn.classList.remove('next-mode');
    }
  } else if (q.type === 'stat_sheet_guess') {
    renderStatSheetGuess(q, arena);
    if (mainBtn) {
      mainBtn.style.display = 'none';
      mainBtn.disabled = true;
    }
  } else if (q.type === 'missing_starter') {
    renderMissingStarter(q, arena);
    if (mainBtn) {
      mainBtn.style.display = 'none';
      mainBtn.disabled = true;
    }
  } else if (q.type === 'quad_choice') {
    renderQuadChoice(q, arena);
    if (mainBtn) {
      mainBtn.style.display = 'none';
      mainBtn.disabled = true;
    }
  } else if (q.type === 'group_combined' || q.type === 'dynamic_duos') {
    renderGroup(q, arena);
    if (mainBtn) {
      mainBtn.style.display = 'none';
      mainBtn.disabled = true;
    }
  } else {
    renderComparison(q, arena);
    if (mainBtn) {
      mainBtn.style.display = 'none';
      mainBtn.disabled = true;
    }
  }
}

// Render Comparison (Thin Black Outlined Boxes)
function renderComparison(q, container) {
  const grid = document.createElement('div');
  grid.className = 'comparison-columns';

  q.options.forEach((opt, idx) => {
    const box = document.createElement('div');
    box.className = 'option-box';
    box.id = `opt-${idx}`;
    box.onclick = () => handleChoice(idx);

    box.innerHTML = `
      <div>
        <div class="box-title">${opt.title}</div>
        ${opt.subtitle ? `<div class="box-meta">${opt.subtitle}</div>` : ''}
      </div>
      <div class="box-stat-reveal">
        <div class="reveal-figure">${opt.displayVal}</div>
      </div>
    `;
    grid.appendChild(box);
  });

  container.appendChild(grid);
}

// Render Group Combined
function renderGroup(q, container) {
  const grid = document.createElement('div');
  grid.className = 'group-comparison-columns';

  [q.groupA, q.groupB].forEach((grp, idx) => {
    const box = document.createElement('div');
    box.className = 'group-box';
    box.id = `group-${idx}`;
    box.onclick = () => handleChoice(idx);

    const membersHtml = grp.members.map(m => `
      <div class="group-player-row">
        <span>${m.name}</span>
        ${m.goals !== undefined ? `<span class="player-score-inline group-stat-reveal">${m.goals} goals</span>` : ''}
      </div>
    `).join('');

    box.innerHTML = `
      <div class="group-box-label">${grp.name}</div>
      <div class="group-members-list">${membersHtml}</div>
      <div class="group-total-row">
        <div class="group-total-figure">${grp.totalLabel || `${grp.total} Total Goals`}</div>
      </div>
    `;
    grid.appendChild(box);
  });

  container.appendChild(grid);
}

// Render Clean Ordering (Sliding Cards with Mobile Touch, Tap-to-Swap, and Move Arrows)
let selectedOrderBox = null;
let orderTapState = [];

function renderOrdering(q, container) {
  selectedOrderBox = null;
  const hint = document.createElement('div');
  hint.className = 'sorting-instruction-hint';
  hint.textContent = 'Drag cards or use ▲ ▼ arrows — highest at top.';
  container.appendChild(hint);

  const stack = document.createElement('div');
  stack.className = 'clean-order-stack';
  stack.id = 'orderStack';
  q.items.forEach((item, index) => {
    const box = document.createElement('div');
    box.className = 'order-box';
    box.draggable = true;
    box.dataset.id = item.id;
    box.innerHTML = `
      <div class="order-box-left">
        <span class="order-grip" aria-hidden="true">⋮⋮</span>
        <span class="order-index">${index + 1}</span>
        <div class="order-info">
          <div class="order-name">${item.name}</div>
          <div class="order-team">${item.teams}</div>
        </div>
      </div>
      <div class="order-box-right">
        <div class="order-stat-val">${item.displayVal}</div>
        <div class="order-move-btns">
          <button type="button" class="order-move-btn" aria-label="Move up" onclick="moveOrderBox('${item.id}', -1, event)">▲</button>
          <button type="button" class="order-move-btn" aria-label="Move down" onclick="moveOrderBox('${item.id}', 1, event)">▼</button>
        </div>
      </div>
    `;
    box.addEventListener('dragstart', e => {
      if (gameState.isAnswered) { e.preventDefault(); return; }
      box.classList.add('dragging');
      if (e.dataTransfer) { e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', item.id); }
    });
    box.addEventListener('dragend', () => { box.classList.remove('dragging'); updateOrderIndices(); });

    // Touch drag-and-drop for mobile (ignoring arrow button taps)
    let touchStartY = 0;
    let isTouchDragging = false;
    box.addEventListener('touchstart', e => {
      if (gameState.isAnswered) return;
      if (e.target.closest('.order-move-btn')) return;
      if (!e.touches || e.touches.length !== 1) return;
      touchStartY = e.touches[0].clientY;
      isTouchDragging = false;
    }, { passive: true });

    box.addEventListener('touchmove', e => {
      if (gameState.isAnswered) return;
      if (e.target.closest('.order-move-btn')) return;
      if (!e.touches || e.touches.length !== 1) return;
      const y = e.touches[0].clientY;
      if (!isTouchDragging && Math.abs(y - touchStartY) > 6) {
        isTouchDragging = true;
        box.classList.add('dragging');
      }
      if (isTouchDragging) {
        e.preventDefault();
        const after = getDragAfter(stack, y);
        if (after == null) stack.appendChild(box);
        else if (after !== box) stack.insertBefore(box, after);
        updateOrderIndices();
      }
    }, { passive: false });

    const endTouchDrag = () => {
      if (isTouchDragging) {
        box.classList.remove('dragging');
        updateOrderIndices();
        isTouchDragging = false;
      }
    };
    box.addEventListener('touchend', endTouchDrag);
    box.addEventListener('touchcancel', endTouchDrag);

    stack.appendChild(box);
  });
  stack.addEventListener('dragover', e => {
    if (gameState.isAnswered) return;
    e.preventDefault();
    const dragging = stack.querySelector('.dragging');
    if (!dragging) return;
    const after = getDragAfter(stack, e.clientY);
    if (after == null) stack.appendChild(dragging); else if (after !== dragging) stack.insertBefore(dragging, after);
  });
  container.appendChild(stack);
}

function handleOrderBoxTap(box) {
  if (gameState.isAnswered) return;
  const stack = document.getElementById('orderStack');
  if (!stack) return;

  if (!selectedOrderBox) {
    selectedOrderBox = box;
    box.classList.add('selected');
  } else if (selectedOrderBox === box) {
    selectedOrderBox.classList.remove('selected');
    selectedOrderBox = null;
  } else {
    // Swap positions of selectedOrderBox and box
    const boxes = [...stack.querySelectorAll('.order-box')];
    const idx1 = boxes.indexOf(selectedOrderBox);
    const idx2 = boxes.indexOf(box);

    if (idx1 !== -1 && idx2 !== -1) {
      if (idx1 < idx2) {
        stack.insertBefore(selectedOrderBox, box.nextSibling);
      } else {
        stack.insertBefore(selectedOrderBox, box);
      }
    }
    selectedOrderBox.classList.remove('selected');
    selectedOrderBox = null;
    updateOrderIndices();
  }
}

function moveOrderBox(id, direction, e) {
  if (e) e.stopPropagation();
  if (gameState.isAnswered) return;
  const stack = document.getElementById('orderStack');
  if (!stack) return;
  const boxes = [...stack.querySelectorAll('.order-box')];
  const idx = boxes.findIndex(b => b.dataset.id === id);
  if (idx === -1) return;

  const targetIdx = idx + direction;
  if (targetIdx < 0 || targetIdx >= boxes.length) return;

  const currentBox = boxes[idx];
  const targetBox = boxes[targetIdx];

  if (direction < 0) {
    stack.insertBefore(currentBox, targetBox);
  } else {
    stack.insertBefore(currentBox, targetBox.nextSibling);
  }
  updateOrderIndices();
}

function getDragAfter(container, y) {
  const items = [...container.querySelectorAll('.order-box:not(.dragging)')];
  return items.reduce((closest, child) => {
    const box = child.getBoundingClientRect();
    const offset = y - box.top - box.height / 2;
    if (offset < 0 && offset > closest.offset) {
      return { offset: offset, element: child };
    } else {
      return closest;
    }
  }, { offset: Number.NEGATIVE_INFINITY }).element;
}

function updateOrderIndices() {
  document.querySelectorAll('.order-box').forEach((box, i) => {
    const idxEl = box.querySelector('.order-index');
    if (idxEl) idxEl.textContent = `${i + 1}`;
  });
}

function submitOrder() {
  if (gameState.isAnswered) return;
  const q = gameState.currentQuestion;
  let current;
  if (document.getElementById('tapRankList')) {
    if (orderTapState.length < q.items.length) { showArenaHint('Tap every player to rank them first.'); return; }
    current = [...orderTapState];
    // Show each player's value and whether their rank was right.
    document.querySelectorAll('.tap-rank-item').forEach(el => {
      const right = q.correctOrderIds.indexOf(el.dataset.id) === current.indexOf(el.dataset.id);
      el.classList.add(right ? 'winner-box' : 'loser-box');
    });
    const list = document.getElementById('tapRankList');
    q.correctOrderIds.forEach(id => list.appendChild(list.querySelector(`[data-id="${id}"]`)));
  } else {
    const boxes = [...document.querySelectorAll('.order-box')];
    current = boxes.map(b => b.dataset.id);
    boxes.forEach((b, idx) => {
      b.draggable = false;
      const right = q.correctOrderIds[idx] === b.dataset.id;
      b.classList.add(right ? 'winner-box' : 'loser-box');
    });
  }
  processAnswer(current.join('|') === q.correctOrderIds.join('|'));
}

// --------------------------------------------------------------------------
// RENDERERS FOR DYNAMIC FORMATS & EXPERT TOPICS
// --------------------------------------------------------------------------

// 1. Stat Sheet Guess Renderer
function renderStatSheetGuess(q, container) {
  const c = q.statCard;
  const card = document.createElement('div');
  card.className = 'blind-stat-card';
  card.innerHTML = `
    <div class="stat-card-grid">
      <div class="stat-cell"><span class="cell-val">${c.goals}</span><span class="cell-lbl">Goals</span></div>
      <div class="stat-cell"><span class="cell-val">${c.appearances}</span><span class="cell-lbl">Appearances</span></div>
      <div class="stat-cell"><span class="cell-val">${c.gpg}</span><span class="cell-lbl">Goals / game</span></div>
      <div class="stat-cell"><span class="cell-val">${c.teams}</span><span class="cell-lbl">Teams</span></div>
    </div>
  `;
  container.appendChild(card);
  renderQuadChoice(q, container);
}

// 1b. The Missing Starter / Scorer (Scoresheet Lineup Deduction)
function renderMissingStarter(q, container) {
  const card = document.createElement('div');
  card.className = 'missing-starter-table-card';

  let rowsHtml = '';
  if (q.tableRows && Array.isArray(q.tableRows)) {
    q.tableRows.forEach(row => {
      if (row.isMissing) {
        rowsHtml += `
          <tr class="missing-scorer-row">
            <td class="player-col">
              <span class="mystery-badge" id="mysteryBadge">? Mystery Scorer</span>
            </td>
            <td class="goals-col"><strong>${row.goals}</strong></td>
          </tr>
        `;
      } else {
        rowsHtml += `
          <tr>
            <td class="player-col">${row.name}</td>
            <td class="goals-col"><strong>${row.goals}</strong></td>
          </tr>
        `;
      }
    });
  }

  card.innerHTML = `
    <div class="scoresheet-table-wrap">
      <table class="scoresheet-table">
        <thead>
          <tr>
            <th class="player-col">Player</th>
            <th class="goals-col">Goals</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml}
        </tbody>
      </table>
    </div>
  `;
  container.appendChild(card);

  const grid = document.createElement('div');
  grid.className = 'quad-options-grid missing-starter-options-grid';

  q.options.forEach((opt, idx) => {
    const box = document.createElement('div');
    box.className = 'option-box';
    box.id = `opt-${idx}`;
    box.onclick = () => {
      const badge = document.getElementById('mysteryBadge');
      if (badge && q.targetName) {
        badge.textContent = q.targetName;
        badge.classList.add('revealed');
      }
      handleChoice(idx);
    };

    box.innerHTML = `
      <div>
        <div class="box-title">${opt.title}</div>
      </div>
      <div class="box-stat-reveal">
        <div class="reveal-figure">${opt.displayVal}</div>
        <div class="reveal-label">Match Verification</div>
      </div>
    `;
    grid.appendChild(box);
  });

  container.appendChild(grid);
}

// 1c. Quad Choice Renderer (e.g. Squad Season Top Scorer)
function renderQuadChoice(q, container) {
  const grid = document.createElement('div');
  grid.className = 'quad-options-grid missing-starter-options-grid';

  q.options.forEach((opt, idx) => {
    const box = document.createElement('div');
    box.className = 'option-box';
    box.id = `opt-${idx}`;
    box.onclick = () => handleChoice(idx);

    box.innerHTML = `
      <div>
        <div class="box-title">${opt.title}</div>
      </div>
      <div class="box-stat-reveal">
        <div class="reveal-figure">${opt.displayVal}</div>
        <div class="reveal-label">Official BUCS Stat</div>
      </div>
    `;
    grid.appendChild(box);
  });

  container.appendChild(grid);
}

// 2. Squad Sorting Bins
let sortingState = {
  selectedPlayer: null,
  assignments: { A: [], B: [] }
};

// Squad sorting: pick-then-place or drag on a laptop, one row per player with two buttons on a phone.
function renderSquadSorting(q, container) {
  sortingState = { selectedPlayer: null, assignments: { A: [], B: [] } };
  if (gameState.isMobileLayout) {
    const hint = document.createElement('div');
    hint.className = 'sorting-instruction-hint';
    hint.textContent = 'For each player, pick the team they have played more games for.';
    container.appendChild(hint);
    const rows = document.createElement('div');
    rows.className = 'sort-rows';
    const shortA = squadShort(q.squadA), shortB = squadShort(q.squadB);
    q.players.forEach(p => {
      const row = document.createElement('div');
      row.className = 'sort-row';
      row.dataset.name = p.name;
      row.innerHTML = `
        <div class="sort-row-name">${p.name}<span class="sort-row-answer">${p.desc}</span></div>
        <div class="sort-row-btns">
          <button type="button" class="sort-choice" data-squad="A">${shortA}</button>
          <button type="button" class="sort-choice" data-squad="B">${shortB}</button>
        </div>
      `;
      row.querySelectorAll('.sort-choice').forEach(b => {
        b.onclick = () => {
          if (gameState.isAnswered) return;
          sortingState.assignments.A = sortingState.assignments.A.filter(n => n !== p.name);
          sortingState.assignments.B = sortingState.assignments.B.filter(n => n !== p.name);
          sortingState.assignments[b.dataset.squad].push(p.name);
          row.querySelectorAll('.sort-choice').forEach(x => x.classList.toggle('chosen', x === b));
        };
      });
      rows.appendChild(row);
    });
    container.appendChild(rows);
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'sorting-container';
  const hint = document.createElement('div');
  hint.className = 'sorting-instruction-hint';
  hint.textContent = 'Drag each player into a team, or click a player then click a team.';
  wrap.appendChild(hint);
  const pool = document.createElement('div');
  pool.className = 'sorting-pool';
  pool.id = 'sortingPool';
  pool.onclick = () => { if (sortingState.selectedPlayer) unassignSortingChip(sortingState.selectedPlayer); };
  q.players.forEach(p => {
    const chip = document.createElement('div');
    chip.className = 'player-chip';
    chip.dataset.name = p.name;
    chip.textContent = p.name;
    chip.draggable = true;
    chip.onclick = e => selectSortingChip(p.name, e);
    chip.ondblclick = e => { e.stopPropagation(); unassignSortingChip(p.name); };
    chip.addEventListener('dragstart', e => { sortingState.selectedPlayer = p.name; if (e.dataTransfer) e.dataTransfer.setData('text/plain', p.name); });
    pool.appendChild(chip);
  });
  wrap.appendChild(pool);
  const binsGrid = document.createElement('div');
  binsGrid.className = 'sorting-bins-grid';
  [['A', q.squadA], ['B', q.squadB]].forEach(([k, title]) => {
    const bin = document.createElement('div');
    bin.className = 'sorting-bin';
    bin.id = `bin-${k}`;
    bin.onclick = () => placeSortingChip(k);
    bin.addEventListener('dragover', e => { e.preventDefault(); bin.classList.add('drag-over'); });
    bin.addEventListener('dragleave', () => bin.classList.remove('drag-over'));
    bin.addEventListener('drop', e => { e.preventDefault(); bin.classList.remove('drag-over'); placeSortingChip(k); });
    bin.innerHTML = `<div class="sorting-bin-title">${title}</div><div class="sorting-bin-items" id="binItems-${k}"></div>`;
    binsGrid.appendChild(bin);
  });
  wrap.appendChild(binsGrid);
  container.appendChild(wrap);
}

function unassignSortingChip(playerName) {
  if (gameState.isAnswered || !playerName) return;
  sortingState.assignments.A = sortingState.assignments.A.filter(n => n !== playerName);
  sortingState.assignments.B = sortingState.assignments.B.filter(n => n !== playerName);
  sortingState.selectedPlayer = null;
  refreshSortingView();
}

function selectSortingChip(playerName, event) {
  if (gameState.isAnswered) return;
  if (event) event.stopPropagation();

  const isAssigned = sortingState.assignments.A.includes(playerName) || sortingState.assignments.B.includes(playerName);

  if (sortingState.selectedPlayer === playerName) {
    if (isAssigned) {
      // Double press on assigned player: unassign back to unassigned pool
      unassignSortingChip(playerName);
      return;
    } else {
      // Click again while in pool: deselect
      sortingState.selectedPlayer = null;
      refreshSortingView();
      return;
    }
  }

  sortingState.selectedPlayer = playerName;
  refreshSortingView();
}

function placeSortingChip(targetSquad) {
  if (gameState.isAnswered || !sortingState.selectedPlayer) return;
  const name = sortingState.selectedPlayer;

  const currentSquad = sortingState.assignments.A.includes(name) ? 'A' : (sortingState.assignments.B.includes(name) ? 'B' : null);

  // If already in this squad and user clicks the same squad box, unassign back to pool
  if (currentSquad === targetSquad) {
    unassignSortingChip(name);
    return;
  }

  // Otherwise, remove from old squad and assign to targetSquad
  sortingState.assignments.A = sortingState.assignments.A.filter(n => n !== name);
  sortingState.assignments.B = sortingState.assignments.B.filter(n => n !== name);

  sortingState.assignments[targetSquad].push(name);
  sortingState.selectedPlayer = null;
  refreshSortingView();
}

function refreshSortingView() {
  const pool = document.getElementById('sortingPool');
  const binA = document.getElementById('binItems-A');
  const binB = document.getElementById('binItems-B');
  if (!pool || !binA || !binB) return;

  document.querySelectorAll('.player-chip').forEach(c => {
    const chipName = c.dataset.name;
    c.classList.remove('selected');
    if (sortingState.selectedPlayer === chipName) {
      c.classList.add('selected');
    }

    if (sortingState.assignments.A.includes(chipName)) {
      binA.appendChild(c);
    } else if (sortingState.assignments.B.includes(chipName)) {
      binB.appendChild(c);
    } else {
      pool.appendChild(c);
    }
  });
}

function submitSquadSorting() {
  if (gameState.isAnswered) return;
  const q = gameState.currentQuestion;
  if (sortingState.assignments.A.length + sortingState.assignments.B.length < q.players.length) {
    showArenaHint(`Put all ${q.players.length} players in a team first.`);
    return;
  }
  let allCorrect = true;
  q.players.forEach(p => {
    const assigned = sortingState.assignments.A.includes(p.name) ? 'A' : 'B';
    if (assigned !== p.squad) allCorrect = false;
    const row = document.querySelector(`.sort-row[data-name="${p.name}"]`);
    if (row) row.classList.add(assigned === p.squad ? 'winner-box' : 'loser-box');
  });
  processAnswer(allCorrect);
}

// 3. Precision Slider Renderer
function renderPrecisionSlider(q, container) {
  const wrap = document.createElement('div');
  wrap.className = 'slider-container';

  wrap.innerHTML = `
    <div class="slider-val-readout" id="sliderValDisplay">${q.defaultVal}</div>
    <div class="slider-val-unit">Estimated BUCS Goals</div>
    <input type="range" class="clean-slider" id="precisionRange" min="0" max="${q.maxVal}" value="${q.defaultVal}" oninput="document.getElementById('sliderValDisplay').textContent = this.value">
    <div class="slider-axis">
      <span>0 Goals</span>
      <span>${Math.round(q.maxVal / 2)} Goals</span>
      <span>${q.maxVal} Goals</span>
    </div>
  `;

  container.appendChild(wrap);
}

function submitPrecisionSlider() {
  if (gameState.isAnswered) return;
  const q = gameState.currentQuestion;
  const slider = document.getElementById('precisionRange');
  if (!slider) return;

  const guess = parseInt(slider.value, 10);
  const diff = Math.abs(guess - q.actual);
  const isCorrect = (diff <= 1); // User requirement: Allow +- 1

  slider.disabled = true;
  if (isCorrect) {
    if (diff === 0) {
      q.explanation = `Exact bullseye! (Your guess: ${guess}). ${q.explanation}`;
    } else {
      q.explanation = `Within ±1 tolerance! (Your guess: ${guess}, Actual: ${q.actual}). ${q.explanation}`;
    }
  } else {
    q.explanation = `Off by ${diff} goals (Your guess: ${guess}, Actual: ${q.actual}; ±1 allowed). ${q.explanation}`;
  }
  processAnswer(isCorrect);
}

// 4. Fixture Scoreline Builder Renderer (4 Click/Drag Number Options)
let scoreBuilderState = {
  selectedChipVal: null,
  slotBristol: null,
  slotOpp: null
};

function renderScoreBuilder(q, container) {
  scoreBuilderState = {
    selectedChipVal: null,
    slotBristol: null,
    slotOpp: null
  };

  const wrap = document.createElement('div');
  wrap.className = 'score-builder-container';

  // Pool of 4 numbers
  const pool = document.createElement('div');
  pool.className = 'score-numbers-pool';
  pool.id = 'scoreNumbersPool';

  q.numberOptions.forEach((num, idx) => {
    const chip = document.createElement('div');
    chip.className = 'score-number-chip';
    chip.id = `chip-${idx}`;
    chip.dataset.val = num;
    chip.draggable = true;
    chip.textContent = num;

    // Click to select or auto-slot
    chip.onclick = () => onScoreChipClick(chip, num);

    // HTML5 Drag and drop
    chip.ondragstart = (e) => {
      e.dataTransfer.setData('text/plain', num.toString());
      e.dataTransfer.setData('chip-id', chip.id);
    };

    pool.appendChild(chip);
  });

  // Slots Grid
  const grid = document.createElement('div');
  grid.className = 'score-slots-grid';

  grid.innerHTML = `
    <div class="team-score-slot" id="slot-bristol" onclick="onSlotClick('bristol')">
      <div class="slot-team">${q.match.team}</div>
      <div class="slot-val" id="slotValBristol">?</div>
      <div class="slot-hint" id="slotHintBristol">Click or Drag Number</div>
    </div>
    <div class="score-vs-divider">VS</div>
    <div class="team-score-slot" id="slot-opp" onclick="onSlotClick('opp')">
      <div class="slot-team">${q.match.opp}</div>
      <div class="slot-val" id="slotValOpp">?</div>
      <div class="slot-hint" id="slotHintOpp">Click or Drag Number</div>
    </div>
  `;

  wrap.appendChild(pool);
  wrap.appendChild(grid);
  container.appendChild(wrap);

  // Setup drag drop targets
  const attachDropZone = (slotEl, slotKey) => {
    if (!slotEl) return;
    slotEl.ondragover = (e) => {
      e.preventDefault();
      slotEl.classList.add('hover');
    };
    slotEl.ondragleave = () => {
      slotEl.classList.remove('hover');
    };
    slotEl.ondrop = (e) => {
      e.preventDefault();
      slotEl.classList.remove('hover');
      const valStr = e.dataTransfer.getData('text/plain');
      if (valStr !== '') {
        placeNumberInSlot(slotKey, parseInt(valStr, 10));
      }
    };
  };

  attachDropZone(document.getElementById('slot-bristol'), 'bristol');
  attachDropZone(document.getElementById('slot-opp'), 'opp');
  updateScoreBuilderUI();
}

function onScoreChipClick(chip, num) {
  if (gameState.isAnswered) return;

  // If already slotted somewhere, clicking returns it to pool
  if (chip.classList.contains('slotted')) {
    if (scoreBuilderState.slotBristol === num) placeNumberInSlot('bristol', null);
    else if (scoreBuilderState.slotOpp === num) placeNumberInSlot('opp', null);
    return;
  }

  // If clicked chip is currently selected, toggle selection off
  if (scoreBuilderState.selectedChipVal === num) {
    scoreBuilderState.selectedChipVal = null;
    updateScoreBuilderUI();
    return;
  }

  // Select this chip
  scoreBuilderState.selectedChipVal = num;
  updateScoreBuilderUI();

  // If one slot is empty, auto-place it there for convenience
  if (scoreBuilderState.slotBristol === null) {
    placeNumberInSlot('bristol', num);
    scoreBuilderState.selectedChipVal = null;
  } else if (scoreBuilderState.slotOpp === null) {
    placeNumberInSlot('opp', num);
    scoreBuilderState.selectedChipVal = null;
  }
}

function onSlotClick(slotKey) {
  if (gameState.isAnswered) return;
  // If slot already has a value, remove it back to pool
  if (scoreBuilderState[slotKey === 'bristol' ? 'slotBristol' : 'slotOpp'] !== null) {
    placeNumberInSlot(slotKey, null);
    return;
  }
  // If a chip is currently selected, place it here
  if (scoreBuilderState.selectedChipVal !== null) {
    placeNumberInSlot(slotKey, scoreBuilderState.selectedChipVal);
    scoreBuilderState.selectedChipVal = null;
  }
}

function placeNumberInSlot(slotKey, num) {
  if (gameState.isAnswered) return;
  const isBristol = (slotKey === 'bristol');

  // If the number was in the OTHER slot, vacate it from the other slot
  if (num !== null) {
    if (isBristol && scoreBuilderState.slotOpp === num) {
      scoreBuilderState.slotOpp = null;
    } else if (!isBristol && scoreBuilderState.slotBristol === num) {
      scoreBuilderState.slotBristol = null;
    }
  }

  if (isBristol) {
    scoreBuilderState.slotBristol = num;
  } else {
    scoreBuilderState.slotOpp = num;
  }

  updateScoreBuilderUI();
}

function updateScoreBuilderUI() {
  const bristolEl = document.getElementById('slot-bristol');
  const oppEl = document.getElementById('slot-opp');
  const bristolValEl = document.getElementById('slotValBristol');
  const oppValEl = document.getElementById('slotValOpp');
  const bristolHint = document.getElementById('slotHintBristol');
  const oppHint = document.getElementById('slotHintOpp');
  const mainBtn = document.getElementById('mainActionBtn');

  if (bristolValEl) {
    bristolValEl.textContent = scoreBuilderState.slotBristol !== null ? scoreBuilderState.slotBristol : '?';
    if (bristolEl) {
      if (scoreBuilderState.slotBristol !== null) {
        bristolEl.classList.add('filled');
        if (bristolHint) bristolHint.textContent = 'Click to Clear';
      } else {
        bristolEl.classList.remove('filled');
        if (bristolHint) bristolHint.textContent = 'Click or Drag Number';
      }
    }
  }

  if (oppValEl) {
    oppValEl.textContent = scoreBuilderState.slotOpp !== null ? scoreBuilderState.slotOpp : '?';
    if (oppEl) {
      if (scoreBuilderState.slotOpp !== null) {
        oppEl.classList.add('filled');
        if (oppHint) oppHint.textContent = 'Click to Clear';
      } else {
        oppEl.classList.remove('filled');
        if (oppHint) oppHint.textContent = 'Click or Drag Number';
      }
    }
  }

  // Update chip styles
  const chips = document.querySelectorAll('.score-number-chip');
  chips.forEach(chip => {
    const val = parseInt(chip.dataset.val, 10);
    const isSlotted = (val === scoreBuilderState.slotBristol || val === scoreBuilderState.slotOpp);
    const isSelected = (val === scoreBuilderState.selectedChipVal);

    chip.classList.toggle('slotted', isSlotted);
    chip.classList.toggle('selected', isSelected);
  });

  // Submit button enablement
  if (mainBtn && gameState.currentQuestion && gameState.currentQuestion.type === 'score_builder' && !gameState.isAnswered) {
    const bothFilled = (scoreBuilderState.slotBristol !== null && scoreBuilderState.slotOpp !== null);
    mainBtn.disabled = !bothFilled;
    mainBtn.textContent = bothFilled ? 'Submit Score' : 'Assign Both Scores';
  }
}

function submitScoreBuilder() {
  if (gameState.isAnswered) return;
  const q = gameState.currentQuestion;
  if (!q || scoreBuilderState.slotBristol === null || scoreBuilderState.slotOpp === null) return;

  const isCorrect = (scoreBuilderState.slotBristol === q.match.bristolScore && scoreBuilderState.slotOpp === q.match.oppScore);
  processAnswer(isCorrect);
}

function handleChoice(idx) {
  if (gameState.isAnswered) return;
  const isCorrect = (idx === gameState.currentQuestion.correctIndex);
  processAnswer(isCorrect, idx);
}

function processAnswer(isCorrect, selectedIdx) {
  gameState.isAnswered = true;
  document.getElementById('interactionArena').classList.add('revealed');

  const q = gameState.currentQuestion;

  if (q.type === 'group_combined' || q.type === 'dynamic_duos') {
    const box0 = document.getElementById('group-0');
    const box1 = document.getElementById('group-1');
    if (box0 && box1) {
      if (q.correctIndex === 0) {
        box0.classList.add('winner-box');
        box1.classList.add('loser-box');
      } else {
        box1.classList.add('winner-box');
        box0.classList.add('loser-box');
      }
      if (selectedIdx !== undefined && selectedIdx !== null) {
        const chosen = document.getElementById(`group-${selectedIdx}`);
        if (chosen) {
          chosen.classList.add('selected');
          if (!isCorrect) chosen.classList.add('chosen-incorrect');
        }
      }
    }
  } else if (q.type === 'squad_sorting') {
    q.players.forEach(p => {
      const chip = document.querySelector(`.player-chip[data-name="${p.name}"]`);
      if (chip) {
        const assignedSquad = sortingState.assignments.A.includes(p.name) ? 'A' : (sortingState.assignments.B.includes(p.name) ? 'B' : null);
        if (assignedSquad === p.squad) {
          chip.classList.add('winner-box');
        } else {
          chip.classList.add('loser-box');
        }
      }
    });
  } else if (q.options) {
    const mysteryBadge = document.getElementById('mysteryBadge');
    if (mysteryBadge && q.targetName) {
      mysteryBadge.textContent = q.targetName;
      mysteryBadge.classList.add('revealed');
    }
    q.options.forEach((opt, idx) => {
      const el = document.getElementById(`opt-${idx}`);
      if (el) {
        if (idx === q.correctIndex) {
          el.classList.add('winner-box');
        } else {
          el.classList.add('loser-box');
        }
        if (selectedIdx === idx) {
          el.classList.add('selected');
          if (!isCorrect) el.classList.add('chosen-incorrect');
        }
      }
    });
  }

  const feedbackInline = document.getElementById('feedbackInline');
  const headline = document.getElementById('feedbackHeadline');
  const text = document.getElementById('feedbackText');
  const mainBtn = document.getElementById('mainActionBtn');

  // Handle Daily Quiz & Challenge Sprint Scoring & Progression
  if (gameState.gameMode === 'daily' || gameState.gameMode === 'challenge') {
    if (gameState.dailyTimerInterval) {
      clearInterval(gameState.dailyTimerInterval);
      gameState.dailyTimerInterval = null;
    }
    const elapsedSec = Math.max(0, (Date.now() - gameState.questionStartTime) / 1000);
    let pts = 0;
    if (isCorrect) {
      pts = elapsedSec >= 30 ? 50 : Math.max(50, Math.round(100 - (elapsedSec / 30) * 50));
    }
    gameState.dailyState.score += pts;
    const hudStreakEl = document.getElementById('hudStreak');
    if (hudStreakEl) hudStreakEl.textContent = `${gameState.dailyState.score} pts`;
    gameState.dailyState.results.push({
      questionIndex: gameState.dailyState.questionIndex,
      prompt: q.prompt,
      isCorrect: isCorrect,
      pts: pts,
      elapsed: elapsedSec
    });

    const totalQ = gameState.dailyState.totalQuestions || 5;
    const isLast = gameState.dailyState.questionIndex >= (totalQ - 1);

    if (headline) {
      headline.textContent = isCorrect ? `Correct (+${pts} pts)` : 'Incorrect (0 pts)';
      headline.className = isCorrect ? 'feedback-badge' : 'feedback-badge incorrect';
    }
    if (text) {
      text.textContent = `${q.explanation} • Time: ${elapsedSec.toFixed(1)}s (${pts} points earned)`;
    }
    if (feedbackInline) feedbackInline.style.display = 'flex';

    if (!isCorrect) {
      document.body.classList.add('flash-incorrect');
      setTimeout(() => { document.body.classList.remove('flash-incorrect'); }, 500);
    }

    if (mainBtn) {
      mainBtn.style.display = 'inline-flex';
      mainBtn.disabled = false;
      mainBtn.classList.add('next-mode');
      if (isLast) {
        if (gameState.gameMode === 'challenge') {
          mainBtn.textContent = 'Finish Man Up & View Score';
          mainBtn.onclick = showChallengeResults;
        } else {
          mainBtn.textContent = 'Finish Daily Quiz & View Score';
          mainBtn.onclick = showDailyResults;
        }
      } else {
        const nextQ = gameState.dailyState.questionIndex + 2;
        mainBtn.textContent = `Next Question (Q${nextQ} of ${totalQ}) →`;
        mainBtn.onclick = () => {
          gameState.dailyState.questionIndex += 1;
          loadQuestion();
        };
      }
    }
    return;
  }

  if (isCorrect) {
    if (headline) {
      headline.textContent = 'Correct';
      headline.className = 'feedback-badge';
    }

    gameState.currentStreak += 1;
    saveHighScoreForActiveMode(gameState.currentStreak);
    updateTopRecordUI();
    document.getElementById('hudStreak').textContent = gameState.currentStreak;

    let milestoneBonusMsg = '';

    // Handle Milestones Progress
    if (gameState.gameMode === 'milestones') {
      gameState.milestoneState.intervalProgress += 1;
      
      // Did player complete the interval and earn a heart? (Max 3 lives)
      if (gameState.milestoneState.intervalProgress >= gameState.milestoneState.intervalLength) {
        if (gameState.lives < 3) {
          gameState.lives += 1;
          gameState.milestoneState.justEarnedHeart = true;
          milestoneBonusMsg = ' Milestone cleared! Extra life awarded.';
        } else {
          milestoneBonusMsg = ' Milestone cleared! (Max 3 lives)';
        }

        // Increment distance to next heart by 1 each time!
        gameState.milestoneState.intervalStartQuestion = gameState.currentStreak + 1;
        gameState.milestoneState.intervalProgress = 0;
        gameState.milestoneState.intervalLength += 1;
      }
      renderMilestoneTrack();
    }

    if (text) text.textContent = q.explanation + milestoneBonusMsg;
    if (feedbackInline) feedbackInline.style.display = 'flex';

    if (mainBtn) {
      mainBtn.style.display = 'inline-flex';
      mainBtn.disabled = false;
      mainBtn.textContent = 'Next Question →';
      mainBtn.onclick = nextQuestion;
      mainBtn.classList.add('next-mode');
    }

  } else {
    // Incorrect answer: populate feedback headline and explanation IMMEDIATELY so it never flashes previous text
    if (headline) {
      headline.textContent = 'Incorrect';
      headline.className = 'feedback-badge incorrect';
    }
    if (text) {
      text.textContent = q.explanation;
    }
    if (feedbackInline) feedbackInline.style.display = 'flex';

    document.body.classList.add('flash-incorrect');
    setTimeout(() => {
      document.body.classList.remove('flash-incorrect');
    }, 500);

    const answeredQuestion = q;
    animateHeartBreak(() => {
      if (gameState.currentQuestion !== answeredQuestion) return;
      gameState.lives -= 1;
      renderHearts();

      if (gameState.lives > 0) {
        // Player still has lives remaining!
        if (text) text.textContent = `${q.explanation} (1 Life deducted • ${gameState.lives} remaining)`;
        if (mainBtn) {
          mainBtn.style.display = 'inline-flex';
          mainBtn.disabled = false;
          mainBtn.textContent = 'Next Question →';
          mainBtn.onclick = nextQuestion;
          mainBtn.classList.add('next-mode');
        }
      } else {
        // Sudden death or all lives depleted
        if (text) text.textContent = `${q.explanation} (All lives depleted)`;
        if (mainBtn) {
          mainBtn.style.display = 'inline-flex';
          mainBtn.disabled = false;
          mainBtn.textContent = 'View Summary';
          mainBtn.onclick = showSummary;
          mainBtn.classList.add('next-mode');
        }
      }
    });
  }
}

function nextQuestion() {
  loadQuestion();
}

function showSummary() {
  const actionControlBar = document.getElementById('actionControlBar');
  const arena = document.getElementById('interactionArena');
  const summary = document.getElementById('summaryPanel');
  const breakdownEl = document.getElementById('summaryBreakdown');
  const promptSection = document.querySelector('#gameplayContainer .prompt-section');
  const milestoneSection = document.getElementById('milestoneTrackSection');
  const dailyStrip = document.getElementById('dailyTimerStrip');

  if (actionControlBar) actionControlBar.style.display = 'none';
  if (promptSection) promptSection.style.display = 'none';
  if (milestoneSection) milestoneSection.style.display = 'none';
  if (dailyStrip) dailyStrip.style.display = 'none';
  if (arena) {
    arena.innerHTML = '';
    arena.style.display = 'none';
  }
  if (breakdownEl) breakdownEl.style.display = 'none';

  summary.classList.remove('challenge-summary');
  summary.classList.add('endless-summary');
  summary.style.display = 'flex';

  const titleEl = document.getElementById('summaryTitle') || document.querySelector('#summaryPanel .summary-kicker');
  if (titleEl) titleEl.textContent = 'Series Concluded';

  const restartBtn = document.querySelector('#summaryPanel .summary-buttons button.outline-btn');
  if (restartBtn) restartBtn.textContent = 'Begin New Series';

  document.getElementById('finalStreakDisplay').textContent = `Final Streak: ${gameState.currentStreak}`;
  document.getElementById('finalPbDisplay').textContent = `Personal Best (Endless): ${gameState.highScores[gameState.gameMode]}`;
  updateTopRecordUI();
  updateSettingsVisibility();
}

function restartGame() {
  const modal = document.getElementById('settingsModal');
  if (modal) modal.style.display = 'none';

  if (gameState.gameMode === 'daily') {
    startDailyQuiz();
    return;
  }
  if (gameState.gameMode === 'challenge' && gameState.dailyState && gameState.dailyState.challengeRawCode) {
    const prev = decodeChallengeCode(gameState.dailyState.challengeRawCode);
    if (prev) {
      const freshSeed = pickFreshChallengeSeed(prev.teamIdx, prev.seasonMask, prev.diffIdx, prev.countIdx);
      const { code6 } = encodeChallengeCode(prev.teamIdx, prev.seasonMask, prev.diffIdx, prev.countIdx, freshSeed);
      startChallengeSprint(code6);
      return;
    }
    startChallengeSprint(gameState.dailyState.challengeRawCode);
    return;
  }

  gameState.currentStreak = 0;
  gameState.lives = 1; // start with 1 life in both modes
  gameState.milestoneState = {
    intervalLength: 3,
    intervalProgress: 0,
    intervalStartQuestion: 1,
    justEarnedHeart: false
  };

  const actionControlBar = document.getElementById('actionControlBar');
  if (actionControlBar) actionControlBar.style.display = 'flex';

  document.getElementById('hudStreak').textContent = '0';
  document.getElementById('summaryPanel').style.display = 'none';
  const breakdownEl = document.getElementById('summaryBreakdown');
  if (breakdownEl) breakdownEl.style.display = 'none';
  updateSettingsVisibility();
  loadQuestion();
}

// --------------------------------------------------------------------------
// DAILY QUIZ ENGINE (5 Deterministic Timed Questions, Score / 500)
// --------------------------------------------------------------------------

// Daily quiz: 5 questions, same for everyone each day, getting harder from Q1 to Q5.
function generateDailyQuestionsForDate(dateStr, category = 'mixed') {
  const saved = { seasons: gameState.activeSeasons, teams: gameState.activeTeams, players: gameState.filteredPlayers, filteredTeams: gameState.filteredTeams, sigs: gameState.recentQuestionSignatures };
  const squads = category === 'mens' ? ['Open 1', 'Open 2'] : (category === 'womens' ? ['Female 1', 'Female 2'] : ['Open 1', 'Open 2', 'Female 1', 'Female 2']);
  gameState.activeSeasons = [...ALL_SEASONS];
  gameState.activeTeams = squads;
  const dataset = buildDataset(gameState.activeSeasons, squads);
  gameState.filteredPlayers = dataset.playerList;
  gameState.filteredTeams = dataset.teamList;
  gameState.recentQuestionSignatures = [];
  const players = dataset.playerList;
  const dayIndex = getDailyDayIndex(dateStr);
  const slots = [
    { level: 'easy', types: ['total_caps_comparison', 'higher_peak_season', 'head_to_head', 'over_under_season_goals'] },
    { level: 'easy', types: ['squad_season_top_scorer', 'squad_sorting', 'dual_citizen'] },
    { level: 'medium', types: ['game_top_scorer', 'single_game_peak', 'missing_starter', 'efficiency_benchmark'] },
    { level: 'medium', types: ['ordering', 'group_combined', 'squad_season_highest_gpg'] },
    { level: 'hard', types: ['stat_sheet_guess', 'head_to_head', 'over_under_game_goals', 'ordering'] }
  ];
  const make = (t, rng) => ({
    total_caps_comparison: () => generateTotalCapsQuestion(players, rng, true),
    higher_peak_season: () => generateHigherPeakSeasonQuestion(players, rng, true),
    head_to_head: () => generateHeadToHeadQuestion(players, rng, true),
    over_under_season_goals: () => generateOverUnderSeasonGoalsQuestion(players, rng, true, category),
    squad_season_top_scorer: () => generateSquadSeasonTopScorerQuestion(rng, true, category),
    squad_sorting: () => generateSquadSortingQuestion(players, rng, true, category),
    dual_citizen: () => generateDualCitizenQuestion(players, rng, true, category),
    game_top_scorer: () => generateGameTopScorerQuestion(rng, true),
    single_game_peak: () => generateSingleGamePeakQuestion(rng, true),
    missing_starter: () => generateMissingStarterQuestion(rng, true, category),
    efficiency_benchmark: () => generateEfficiencyBenchmarkQuestion(players, rng, true),
    ordering: () => generateOrderingQuestion(players, rng, true),
    group_combined: () => generateGroupCombinedQuestion(players, rng),
    squad_season_highest_gpg: () => generateSquadSeasonHighestGpgQuestion(rng, true, category),
    stat_sheet_guess: () => generateStatSheetGuessQuestion(players, rng),
    over_under_game_goals: () => generateOverUnderGameGoalsQuestion(rng, true, category)
  }[t] || (() => null))();
  const out = [];
  try {
    slots.forEach((slot, i) => {
      gameState.levelOverride = slot.level;
      const rng = createSeededRNG(getDailySeed(`${dateStr}_${category}_q${i + 1}`));
      const first = Math.abs(dayIndex + i) % slot.types.length;
      const order = [...slot.types.slice(first), ...slot.types.slice(0, first)];
      let q = null;
      for (const t of order) { q = make(t, rng); if (q && !out.some(o => o.signature === q.signature || o.category === q.category)) break; q = null; }
      if (!q) q = generateTotalCapsQuestion(players, rng, true);
      if (q) out.push(q);
    });
  } finally {
    gameState.levelOverride = null;
    gameState.activeSeasons = saved.seasons;
    gameState.activeTeams = saved.teams;
    gameState.filteredPlayers = saved.players;
    gameState.filteredTeams = saved.filteredTeams;
    gameState.recentQuestionSignatures = saved.sigs;
  }
  return out;
}

function startDailyQuiz() {
  const modal = document.getElementById('settingsModal');
  if (modal) modal.style.display = 'none';

  gameState.gameMode = 'daily';

  // Ensure baseline data is loaded
  if (!gameState.filteredPlayers || gameState.filteredPlayers.length === 0) {
    applyFiltersLive(false);
  }

  const category = gameState.dailyCategory || 'mixed';
  const dateStr = getDailyDateStr();
  const dataVer = (typeof DATA_META !== 'undefined' && DATA_META && DATA_META.builtAt) ? DATA_META.builtAt : '0';
  const cacheKey = `bristol_daily_quiz_questions_v5_${dataVer}_${dateStr}_${category}`;
  let dailyQuestions = null;

  try {
    const cached = safeStorageGet(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (Array.isArray(parsed) && parsed.length === 5) {
        dailyQuestions = parsed;
      }
    }
  } catch (e) {
    dailyQuestions = null;
  }

  if (!dailyQuestions || dailyQuestions.length !== 5) {
    dailyQuestions = generateDailyQuestionsForDate(dateStr, category);
    safeStorageSet(cacheKey, JSON.stringify(dailyQuestions));
  }

  gameState.dailyState = {
    dateStr: dateStr,
    category: category,
    questionIndex: 0,
    totalQuestions: dailyQuestions.length,
    questions: dailyQuestions,
    score: 0,
    totalTimeMs: 0,
    results: []
  };

  gameState.currentStreak = 0;
  gameState.lives = 999;
  const actionControlBar = document.getElementById('actionControlBar');
  if (actionControlBar) actionControlBar.style.display = 'flex';
  document.getElementById('hudStreak').textContent = '0 pts';
  document.getElementById('summaryPanel').style.display = 'none';
  const breakdownEl = document.getElementById('summaryBreakdown');
  if (breakdownEl) breakdownEl.style.display = 'none';
  updateSettingsVisibility();
  loadQuestion();
}

function showDailyResults() {
  if (gameState.dailyTimerInterval) {
    clearInterval(gameState.dailyTimerInterval);
    gameState.dailyTimerInterval = null;
  }

  const actionControlBar = document.getElementById('actionControlBar');
  const arena = document.getElementById('interactionArena');
  const summary = document.getElementById('summaryPanel');
  const promptSection = document.querySelector('#gameplayContainer .prompt-section');
  const milestoneSection = document.getElementById('milestoneTrackSection');
  const dailyStrip = document.getElementById('dailyTimerStrip');

  if (actionControlBar) actionControlBar.style.display = 'none';
  if (promptSection) promptSection.style.display = 'none';
  if (milestoneSection) milestoneSection.style.display = 'none';
  if (dailyStrip) dailyStrip.style.display = 'none';
  if (arena) {
    arena.innerHTML = '';
    arena.style.display = 'none';
  }

  const dState = gameState.dailyState;
  const totalQ = dState.totalQuestions || 5;
  const maxPts = totalQ * 100;
  const totalScore = dState.score;
  const correctCount = dState.results.filter(r => r.isCorrect).length;
  const totalTimeSec = dState.results.reduce((acc, r) => acc + (r.elapsed || 0), 0);
  const timeMin = Math.floor(totalTimeSec / 60);
  const timeSec = Math.round(totalTimeSec % 60);
  const timeFormatted = timeMin > 0 ? `${timeMin}m ${timeSec}s` : `${timeSec}s`;

  const cat = dState.category || gameState.dailyCategory || 'mixed';
  const catLabel = cat === 'mens' ? "Men's" : (cat === 'womens' ? "Women's" : "Mixed");

  const dStr = dState.dateStr || getDailyDateStr();
  const attemptsKey = `bristol_daily_attempts_${dStr}_${cat}`;
  const firstScoreKey = `bristol_daily_first_score_${dStr}_${cat}`;
  const legacyScoreKey = `bristol_daily_score_${dStr}_${cat}`;

  let attempts = parseInt(safeStorageGet(attemptsKey, '0'), 10) || 0;
  attempts += 1;
  safeStorageSet(attemptsKey, attempts);

  const isFirstAttempt = (attempts === 1) && !safeStorageGet(firstScoreKey);
  let officialFirstScore = totalScore;

  if (isFirstAttempt) {
    safeStorageSet(firstScoreKey, totalScore);
    safeStorageSet(legacyScoreKey, totalScore);
    const allTimeDaily = parseInt(safeStorageGet('bristol_waterpolo_record_daily', '0'), 10) || 0;
    if (totalScore > allTimeDaily) {
      safeStorageSet('bristol_waterpolo_record_daily', totalScore);
      gameState.highScores.daily = totalScore;
    }
  } else {
    officialFirstScore = getDailyFirstAttemptScore(dStr, cat);
    if (officialFirstScore === null) {
      officialFirstScore = totalScore;
      safeStorageSet(firstScoreKey, totalScore);
    }
  }

  updateTopRecordUI();
  updateHomeUI();

  const titleEl = document.getElementById('summaryTitle') || document.querySelector('#summaryPanel .summary-kicker');
  if (titleEl) titleEl.textContent = `${catLabel} Daily · ${dStr}`;

  const restartBtn = document.querySelector('#summaryPanel .summary-buttons button.outline-btn');
  if (restartBtn) restartBtn.textContent = 'Replay Daily';

  const attemptTag = isFirstAttempt
    ? '1st Attempt'
    : `Attempt #${attempts} (Official: ${officialFirstScore}/${maxPts})`;

  document.getElementById('finalStreakDisplay').textContent = `${totalScore} / ${maxPts} pts`;
  document.getElementById('finalPbDisplay').textContent = `${correctCount}/${totalQ} correct · ${timeFormatted} · ${attemptTag}`;

  const breakdownEl = document.getElementById('summaryBreakdown');
  if (breakdownEl) {
    breakdownEl.style.display = 'flex';
    const recapLine = dState.results.map((r, i) => `Q${i + 1}: ${r.isCorrect ? `+${r.pts}` : '0'}`).join(' | ');
    const shareText = `UBSWPC Mastermind Daily (${catLabel}) — ${dStr}\nScore: ${totalScore}/${maxPts} (${correctCount}/${totalQ}) (${attemptTag}) • ${timeFormatted}\n${recapLine}\nPlay: ${GAME_URL}`;

    const rowsHtml = dState.results.map((r, i) => `
      <div class="challenge-breakdown-row">
        <span class="challenge-qnum">Q${i + 1}</span>
        <span class="challenge-qtext" title="${escHtml(r.prompt)}">${escHtml(r.prompt || `Question ${i + 1}`)}</span>
        <span class="challenge-qscore ${r.isCorrect ? 'correct' : 'incorrect'}">${r.isCorrect ? `+${r.pts}` : '0'}</span>
        <span class="challenge-qtime">${r.elapsed ? r.elapsed.toFixed(1) : '0.0'}s</span>
      </div>
    `).join('');

    breakdownEl.innerHTML = `
      <div class="challenge-results-list">${rowsHtml}</div>
      <div id="dailyShareText" style="display: none;"></div>
      <button type="button" class="challenge-copy-btn" onclick="copyDailyResults()" id="copyDailyBtn">Copy Results</button>
    `;
    const shareEl = document.getElementById('dailyShareText');
    if (shareEl) shareEl.textContent = shareText;
  }

  if (summary) {
    summary.classList.remove('endless-summary');
    summary.classList.add('challenge-summary');
    summary.style.display = 'flex';
  }
  document.getElementById('gameplayContainer').style.display = 'flex';
  document.getElementById('homeScreen').style.display = 'none';
  updateSettingsVisibility();
}

function copyDailyResults() {
  const shareTextEl = document.getElementById('dailyShareText');
  if (!shareTextEl) return;
  const text = shareTextEl.textContent;
  const btn = document.getElementById('copyDailyBtn');
  const origLabel = btn ? (btn.dataset.origLabel || btn.textContent) : 'Copy Results';
  if (btn && !btn.dataset.origLabel) btn.dataset.origLabel = origLabel;
  copyTextToClipboard(
    text,
    () => {
      if (btn) btn.textContent = 'Copied!';
      setTimeout(() => { if (btn) btn.textContent = origLabel; }, 2000);
    },
    () => {
      if (btn) btn.textContent = 'Copy unavailable';
      setTimeout(() => { if (btn) btn.textContent = origLabel; }, 2000);
    }
  );
}

// ==========================================================================
// PLAYER LOOKUP & LEADERBOARDS (MOBILE-OPTIMISED)
// ==========================================================================

const STATS_MIN_RATE_APPS = 5;
let currentLookupPlayerName = null;
let comparePlayerA = null;
let comparePlayerB = null;
let pickingCompareTarget = false;

function escHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatSquadShortList(squads) {
  const order = ['Open 1', 'Open 2', 'Female 1', 'Female 2'];
  const labels = { 'Open 1': 'Open 1s', 'Open 2': 'Open 2s', 'Female 1': "Women's 1s", 'Female 2': "Women's 2s" };
  return [...new Set(squads)]
    .sort((a, b) => order.indexOf(a) - order.indexOf(b))
    .map(s => labels[s] || s)
    .join(', ');
}

// Build player stats for any (seasonScope, teamScope) combination.
// seasonScope: 'all', '2025/26', or an array of seasons (e.g. ['2025/26', '2024/25'])
// teamScope: 'all' | 'open' | 'female' | 'Open 1' | 'Open 2' | 'Female 1' | 'Female 2'
//            or an array of canonical squad names (e.g. ['Open 1', 'Open 2'])
function computeDirectoryStats(seasonScope = 'all', teamScope = 'all') {
  if (typeof SEASONS_DATA === 'undefined') return [];

  const canonicalSquads = ['Open 1', 'Open 2', 'Female 1', 'Female 2'];

  const targetSeasonKeys = Array.isArray(seasonScope)
    ? [...new Set(seasonScope.map(s => String(s).replace('/', '-')).filter(k => SEASONS_DATA[k]))]
    : (seasonScope === 'all'
      ? Object.keys(SEASONS_DATA)
      : [String(seasonScope).replace('/', '-')].filter(k => SEASONS_DATA[k]));
  if (targetSeasonKeys.length === 0) return [];

  let selectedSquads = null;
  if (Array.isArray(teamScope)) {
    selectedSquads = [...new Set(
      teamScope
        .map(t => (canonicalSquads.includes(t) ? t : (SQUAD_DATA_KEY[standardizeSquad(t)] || t)))
        .filter(t => canonicalSquads.includes(t))
    )];
    if (selectedSquads.length === 0) return [];
  } else if (canonicalSquads.includes(teamScope)) {
    selectedSquads = [teamScope];
  }
  const useSquadFilter = Array.isArray(selectedSquads);
  const selectedSquadSet = useSquadFilter ? new Set(selectedSquads) : null;

  // Build exact per-squad W-D-L from MATCH_STATS.matches when filtering to specific squad(s)
  const squadWdlMap = new Map();
  if (useSquadFilter && typeof MATCH_STATS !== 'undefined' && Array.isArray(MATCH_STATS.matches)) {
    const shortSeasonSet = new Set(targetSeasonKeys.map(k => k.slice(2))); // '2025-26' -> '25-26'
    MATCH_STATS.matches.forEach(m => {
      if (!shortSeasonSet.has(m.season)) return;
      if (!selectedSquadSet.has(m.squad)) return;
      if (!Array.isArray(m.roster)) return;
      m.roster.forEach(rp => {
        if (!rp || !rp.name) return;
        const key = rp.name.toLowerCase();
        let rec = squadWdlMap.get(key);
        if (!rec) {
          rec = { wins: 0, draws: 0, losses: 0 };
          squadWdlMap.set(key, rec);
        }
        if (m.result === 'W') rec.wins += 1;
        else if (m.result === 'D') rec.draws += 1;
        else if (m.result === 'L') rec.losses += 1;
      });
    });
  }

  const map = new Map();
  targetSeasonKeys.forEach(sKey => {
    const seasonObj = SEASONS_DATA[sKey];
    if (!seasonObj || !Array.isArray(seasonObj.players)) return;

    seasonObj.players.forEach(p => {
      const gender = (p.gender === 'Female' || p.gender === 'Women') ? 'Female' : 'Open';
      if (!useSquadFilter) {
        if (teamScope === 'open' && gender !== 'Open') return;
        if (teamScope === 'female' && gender !== 'Female') return;
      }

      let apps = 0;
      let goals = 0;
      let goalApps = 0;
      let wins = 0;
      let draws = 0;
      let losses = 0;
      let matchedSquads = [];

      if (useSquadFilter) {
        selectedSquads.forEach(sq => {
          const sqApps = (p.squadAppearances && p.squadAppearances[sq]) ? p.squadAppearances[sq] : 0;
          if (sqApps > 0) {
            apps += sqApps;
            goals += (p.squadGoals && p.squadGoals[sq]) ? p.squadGoals[sq] : 0;
            goalApps += (p.squadGoalApps && p.squadGoalApps[sq]) ? p.squadGoalApps[sq] : 0;
            matchedSquads.push(sq);
          }
        });
        if (apps <= 0) return;
      } else {
        apps = p.appearances || 0;
        if (apps <= 0) return;
        goals = p.goals || 0;
        goalApps = p.goalApps !== undefined ? p.goalApps : (seasonObj.goalsRecorded ? apps : 0);
        wins = p.wins || 0;
        draws = p.draws || 0;
        losses = p.losses || 0;
        if (p.squadAppearances) {
          canonicalSquads.forEach(sq => {
            if (p.squadAppearances[sq] > 0) matchedSquads.push(sq);
          });
        }
      }

      const normKey = p.name.toLowerCase();
      let entry = map.get(normKey);
      if (!entry) {
        entry = {
          name: p.name,
          gender,
          squads: new Set(matchedSquads),
          apps: 0,
          goals: 0,
          goalApps: 0,
          wins: 0,
          draws: 0,
          losses: 0
        };
        map.set(normKey, entry);
      } else {
        matchedSquads.forEach(sq => entry.squads.add(sq));
      }

      entry.apps += apps;
      entry.goals += goals;
      entry.goalApps += goalApps;
      if (!useSquadFilter) {
        entry.wins += wins;
        entry.draws += draws;
        entry.losses += losses;
      }
    });
  });

  return Array.from(map.values()).map(p => {
    if (useSquadFilter) {
      const wdl = squadWdlMap.get(p.name.toLowerCase()) || { wins: 0, draws: 0, losses: 0 };
      p.wins = wdl.wins;
      p.draws = wdl.draws;
      p.losses = wdl.losses;
    }
    const gpg = p.goalApps > 0 ? (p.goals / p.goalApps) : 0;
    const winPct = p.apps > 0 ? ((p.wins / p.apps) * 100) : 0;
    return {
      name: p.name,
      gender: p.gender,
      squads: Array.from(p.squads),
      apps: p.apps,
      goals: p.goals,
      goalApps: p.goalApps,
      wins: p.wins,
      draws: p.draws,
      losses: p.losses,
      gpg,
      winPct
    };
  });
}

// Compute standard competition rank (1, 2, 2, 4) within a list for a numeric getter
function computeRankInfo(list, targetName, getter) {
  const sorted = [...list].sort((a, b) => getter(b) - getter(a));
  const targetVal = getter(sorted.find(p => p.name.toLowerCase() === targetName.toLowerCase()));
  if (targetVal === undefined) return null;
  let higherCount = 0;
  let tiedCount = 0;
  for (const p of sorted) {
    const v = getter(p);
    if (v > targetVal + 1e-9) higherCount++;
    else if (Math.abs(v - targetVal) <= 1e-9) tiedCount++;
  }
  const isLastTie = (higherCount + tiedCount === sorted.length) && tiedCount > 1;
  return { rank: isLastTie ? sorted.length : (higherCount + 1), tied: tiedCount > 1, total: sorted.length };
}

function closeStatsModalOnOverlay(e, modalId) {
  if (e.target && e.target.id === modalId) {
    if (modalId === 'playerLookupModal') closePlayerLookup();
    if (modalId === 'leaderboardModal') closeLeaderboard();
    if (modalId === 'challengeModal') closeChallengeModal();
  }
}

function openPlayerLookup(preselectName = null, seasonOverride = null) {
  const settings = document.getElementById('settingsModal');
  if (settings) settings.style.display = 'none';
  const lb = document.getElementById('leaderboardModal');
  if (lb) lb.style.display = 'none';

  const modal = document.getElementById('playerLookupModal');
  if (!modal) return;

  const seasonEl = document.getElementById('playerLookupSeason');
  if (seasonEl && seasonOverride) seasonEl.value = seasonOverride;

  const input = document.getElementById('playerLookupInput');
  if (input) input.value = '';

  modal.style.display = 'flex';

  if (preselectName) {
    comparePlayerA = null;
    comparePlayerB = null;
    pickingCompareTarget = false;
    showPlayerLookupProfile(preselectName);
  } else {
    currentLookupPlayerName = null;
    comparePlayerA = null;
    comparePlayerB = null;
    pickingCompareTarget = false;
    const profileEl = document.getElementById('playerLookupProfile');
    if (profileEl) profileEl.style.display = 'none';
    renderPlayerLookupResults();
    if (input) setTimeout(() => input.focus(), 50);
  }
}

function closePlayerLookup() {
  const modal = document.getElementById('playerLookupModal');
  if (modal) modal.style.display = 'none';
  currentLookupPlayerName = null;
  comparePlayerA = null;
  comparePlayerB = null;
  pickingCompareTarget = false;
}

function onPlayerLookupSeasonChange() {
  if (comparePlayerA && comparePlayerB) {
    showPlayerComparison(comparePlayerA, comparePlayerB);
  } else if (currentLookupPlayerName && !pickingCompareTarget) {
    showPlayerLookupProfile(currentLookupPlayerName);
  } else {
    renderPlayerLookupResults();
  }
}

function startCompareWithPlayer(playerName) {
  comparePlayerA = playerName;
  comparePlayerB = null;
  pickingCompareTarget = true;
  const input = document.getElementById('playerLookupInput');
  if (input) {
    input.value = '';
    input.placeholder = `Compare ${playerName} with...`;
    input.focus();
  }
  const profileEl = document.getElementById('playerLookupProfile');
  if (profileEl) {
    profileEl.style.display = 'flex';
    profileEl.innerHTML = `
      <div class="lookup-compare-banner">
        <span>Comparing with <strong>${escHtml(playerName)}</strong></span>
        <button type="button" class="lookup-back-btn" onclick="cancelCompareMode()">Cancel</button>
      </div>
    `;
  }
  renderPlayerLookupResults();
}

function cancelCompareMode() {
  const backTo = comparePlayerA;
  pickingCompareTarget = false;
  comparePlayerB = null;
  const input = document.getElementById('playerLookupInput');
  if (input) input.placeholder = 'Search player name...';
  if (backTo) {
    comparePlayerA = null;
    showPlayerLookupProfile(backTo);
  } else {
    clearPlayerLookupProfile();
  }
}

function computeTogetherRecord(nameA, nameB, seasonScope = 'all') {
  let played = 0, wins = 0, draws = 0, losses = 0;
  if (typeof MATCH_STATS === 'undefined' || !Array.isArray(MATCH_STATS.matches)) {
    return { played, wins, draws, losses };
  }
  const shortTarget = seasonScope === 'all' ? null : seasonScope.slice(2).replace('/', '-');
  const aLow = nameA.toLowerCase();
  const bLow = nameB.toLowerCase();
  MATCH_STATS.matches.forEach(m => {
    if (shortTarget && m.season !== shortTarget) return;
    if (!Array.isArray(m.roster)) return;
    let hasA = false, hasB = false;
    for (const rp of m.roster) {
      if (!rp || !rp.name) continue;
      const n = rp.name.toLowerCase();
      if (n === aLow) hasA = true;
      if (n === bLow) hasB = true;
      if (hasA && hasB) break;
    }
    if (hasA && hasB) {
      played += 1;
      if (m.result === 'W') wins += 1;
      else if (m.result === 'D') draws += 1;
      else if (m.result === 'L') losses += 1;
    }
  });
  return { played, wins, draws, losses };
}

function showPlayerComparison(nameA, nameB) {
  const profileEl = document.getElementById('playerLookupProfile');
  const listEl = document.getElementById('playerLookupList');
  const seasonEl = document.getElementById('playerLookupSeason');
  const input = document.getElementById('playerLookupInput');
  if (!profileEl) return;

  comparePlayerA = nameA;
  comparePlayerB = nameB;
  pickingCompareTarget = false;
  if (input) {
    input.value = '';
    input.placeholder = 'Search player name...';
  }
  if (listEl) listEl.style.display = 'none';
  profileEl.style.display = 'flex';

  const seasonScope = seasonEl ? seasonEl.value : 'all';
  const scopeLabel = seasonScope === 'all' ? 'All-Time' : seasonScope;
  const allPlayers = computeDirectoryStats(seasonScope, 'all');
  const pA = allPlayers.find(p => p.name.toLowerCase() === nameA.toLowerCase()) || {
    name: nameA, squads: [], apps: 0, goals: 0, goalApps: 0, wins: 0, draws: 0, losses: 0, gpg: 0, winPct: 0
  };
  const pB = allPlayers.find(p => p.name.toLowerCase() === nameB.toLowerCase()) || {
    name: nameB, squads: [], apps: 0, goals: 0, goalApps: 0, wins: 0, draws: 0, losses: 0, gpg: 0, winPct: 0
  };

  const together = computeTogetherRecord(nameA, nameB, seasonScope);
  const togetherText = together.played > 0
    ? `Played together: <strong>${together.played} game${together.played === 1 ? '' : 's'}</strong> · <strong>${together.wins} win${together.wins === 1 ? '' : 's'}</strong> (${Math.round((together.wins / together.played) * 100)}%)`
    : `Never played in the same BUCS match${seasonScope !== 'all' ? ` in ${escHtml(seasonScope)}` : ''}`;

  const row = (label, dispA, dispB, numA, numB, validA = true, validB = true) => {
    const winA = validA && (!validB || numA > numB + 1e-9);
    const winB = validB && (!validA || numB > numA + 1e-9);
    return `
      <div class="compare-row">
        <div class="compare-val ${winA ? 'winner' : ''}">${dispA}</div>
        <div class="compare-metric">${label}</div>
        <div class="compare-val right ${winB ? 'winner' : ''}">${dispB}</div>
      </div>
    `;
  };

  profileEl.innerHTML = `
    <div class="lookup-profile-head">
      <div class="lookup-player-meta">Comparison · ${escHtml(scopeLabel)}</div>
      <div class="lookup-profile-actions">
        <button type="button" class="lookup-back-btn" onclick="startCompareWithPlayer('${escHtml(nameA).replace(/'/g, "\\'")}')">Swap 2nd</button>
        <button type="button" class="lookup-back-btn" onclick="cancelCompareMode()">← Back</button>
      </div>
    </div>

    <div class="compare-head-grid">
      <div class="compare-player-col">
        <div class="compare-player-name">${escHtml(pA.name)}</div>
        <div class="compare-player-sub">${escHtml(formatSquadShortList(pA.squads) || '—')}</div>
      </div>
      <div class="compare-vs-tag">vs</div>
      <div class="compare-player-col right">
        <div class="compare-player-name">${escHtml(pB.name)}</div>
        <div class="compare-player-sub">${escHtml(formatSquadShortList(pB.squads) || '—')}</div>
      </div>
    </div>

    <div class="compare-rows">
      ${row('Goals', pA.goalApps > 0 ? pA.goals : '—', pB.goalApps > 0 ? pB.goals : '—', pA.goals, pB.goals, pA.goalApps > 0, pB.goalApps > 0)}
      ${row('Games', pA.apps, pB.apps, pA.apps, pB.apps, pA.apps > 0, pB.apps > 0)}
      ${row('Goals / Game', pA.goalApps > 0 ? pA.gpg.toFixed(2) : '—', pB.goalApps > 0 ? pB.gpg.toFixed(2) : '—', parseFloat(pA.gpg.toFixed(2)), parseFloat(pB.gpg.toFixed(2)), pA.goalApps > 0, pB.goalApps > 0)}
      ${row('Win %', pA.apps > 0 ? `${Math.round(pA.winPct)}%` : '—', pB.apps > 0 ? `${Math.round(pB.winPct)}%` : '—', Math.round(pA.winPct), Math.round(pB.winPct), pA.apps > 0, pB.apps > 0)}
      ${row('Record', `${pA.wins}W–${pA.draws}D–${pA.losses}L`, `${pB.wins}W–${pB.draws}D–${pB.losses}L`, pA.wins, pB.wins, pA.apps > 0, pB.apps > 0)}
    </div>

    <div class="compare-together-box">${togetherText}</div>
  `;
}

function renderPlayerLookupResults() {
  const listEl = document.getElementById('playerLookupList');
  const profileEl = document.getElementById('playerLookupProfile');
  const input = document.getElementById('playerLookupInput');
  const seasonEl = document.getElementById('playerLookupSeason');
  if (!listEl) return;

  const query = (input ? input.value : '').trim().toLowerCase();
  const seasonScope = seasonEl ? seasonEl.value : 'all';

  if (query.length > 0 && !pickingCompareTarget) {
    currentLookupPlayerName = null;
    comparePlayerA = null;
    comparePlayerB = null;
    if (profileEl) profileEl.style.display = 'none';
  }

  let allPlayers = computeDirectoryStats(seasonScope, 'all')
    .sort((a, b) => b.apps - a.apps || b.goals - a.goals || a.name.localeCompare(b.name));

  if (pickingCompareTarget && comparePlayerA) {
    allPlayers = allPlayers.filter(p => p.name.toLowerCase() !== comparePlayerA.toLowerCase());
  }

  const matches = query
    ? allPlayers.filter(p => p.name.toLowerCase().includes(query))
    : allPlayers.slice(0, 12);

  listEl.style.display = 'flex';

  if (matches.length === 0) {
    listEl.innerHTML = `<div class="stats-empty">No players found${seasonScope !== 'all' ? ` in ${escHtml(seasonScope)}` : ''}.</div>`;
    return;
  }

  listEl.innerHTML = matches.slice(0, 30).map(p => {
    const safeName = escHtml(p.name).replace(/'/g, "\\'");
    const clickAction = (pickingCompareTarget && comparePlayerA)
      ? `showPlayerComparison('${escHtml(comparePlayerA).replace(/'/g, "\\'")}', '${safeName}')`
      : `showPlayerLookupProfile('${safeName}')`;
    return `
      <button type="button" class="stats-list-row" onclick="${clickAction}">
        <div class="stats-row-left">
          <div class="stats-name-wrap">
            <span class="stats-name">${escHtml(p.name)}</span>
            <span class="stats-sub">${escHtml(formatSquadShortList(p.squads))}</span>
          </div>
        </div>
        <div class="stats-val">${p.apps} apps</div>
      </button>
    `;
  }).join('');
}

function showPlayerLookupProfile(playerName) {
  const profileEl = document.getElementById('playerLookupProfile');
  const listEl = document.getElementById('playerLookupList');
  const seasonEl = document.getElementById('playerLookupSeason');
  if (!profileEl) return;

  currentLookupPlayerName = playerName;
  const seasonScope = seasonEl ? seasonEl.value : 'all';
  const allPlayers = computeDirectoryStats(seasonScope, 'all');
  const player = allPlayers.find(p => p.name.toLowerCase() === playerName.toLowerCase());

  if (listEl) listEl.style.display = 'none';
  profileEl.style.display = 'flex';

  if (!player) {
    profileEl.innerHTML = `
      <div class="lookup-profile-head">
        <div>
          <div class="lookup-player-name">${escHtml(playerName)}</div>
          <div class="lookup-player-meta">No appearances in ${escHtml(seasonScope)}</div>
        </div>
        <button type="button" class="lookup-back-btn" onclick="clearPlayerLookupProfile()">← Search</button>
      </div>
      <div class="stats-empty">Switch season to All-Time to view career stats.</div>
    `;
    return;
  }

  const genderLabel = player.gender === 'Female' ? "Women's" : 'Open';
  const sameGender = allPlayers.filter(p => p.gender === player.gender);

  const appsRank = computeRankInfo(sameGender, player.name, p => p.apps);
  const goalsPool = sameGender.filter(p => p.goalApps > 0);
  const goalsRank = player.goalApps > 0 ? computeRankInfo(goalsPool, player.name, p => p.goals) : null;

  const gpgEligible = sameGender.filter(p => p.goalApps >= STATS_MIN_RATE_APPS);
  const gpgRank = player.goalApps >= STATS_MIN_RATE_APPS ? computeRankInfo(gpgEligible, player.name, p => p.gpg) : null;

  const winEligible = sameGender.filter(p => p.apps >= STATS_MIN_RATE_APPS);
  const winRank = player.apps >= STATS_MIN_RATE_APPS ? computeRankInfo(winEligible, player.name, p => p.winPct) : null;

  const fmtRank = (r) => r ? `#${r.rank}/${r.total} ${genderLabel}` : `Min. ${STATS_MIN_RATE_APPS} apps`;
  const goalsDisplay = player.goalApps > 0 ? `${player.goals}` : '—';
  const goalsRankDisplay = player.goalApps > 0 ? fmtRank(goalsRank) : 'No scorer data';
  const gpgDisplay = player.goalApps > 0 ? player.gpg.toFixed(2) : '—';
  const gpgRankDisplay = player.goalApps > 0 ? fmtRank(gpgRank) : 'No scorer data';
  const winPctDisplay = `${Math.round(player.winPct)}%`;
  const wdlDisplay = `${player.wins}W–${player.draws}D–${player.losses}L`;
  const scopeLabel = seasonScope === 'all' ? 'All-Time' : seasonScope;

  profileEl.innerHTML = `
    <div class="lookup-profile-head">
      <div>
        <div class="lookup-player-name">${escHtml(player.name)}</div>
        <div class="lookup-player-meta">${escHtml(formatSquadShortList(player.squads))} · ${escHtml(scopeLabel)}</div>
      </div>
      <div class="lookup-profile-actions">
        <button type="button" class="lookup-back-btn" onclick="startCompareWithPlayer('${escHtml(player.name).replace(/'/g, "\\'")}')">Compare</button>
        <button type="button" class="lookup-back-btn" onclick="clearPlayerLookupProfile()">← Search</button>
      </div>
    </div>

    <div class="lookup-stat-grid">
      <div class="lookup-stat-card">
        <span class="lookup-stat-label">Goals</span>
        <span class="lookup-stat-value">${goalsDisplay}</span>
        <span class="lookup-stat-rank">${goalsRankDisplay}</span>
      </div>
      <div class="lookup-stat-card">
        <span class="lookup-stat-label">Games Played</span>
        <span class="lookup-stat-value">${player.apps}</span>
        <span class="lookup-stat-rank">${fmtRank(appsRank)}</span>
      </div>
      <div class="lookup-stat-card">
        <span class="lookup-stat-label">Goals / Game</span>
        <span class="lookup-stat-value">${gpgDisplay}</span>
        <span class="lookup-stat-rank">${gpgRankDisplay}</span>
      </div>
      <div class="lookup-stat-card">
        <span class="lookup-stat-label">Win %</span>
        <span class="lookup-stat-value">${winPctDisplay}</span>
        <span class="lookup-stat-sub">${wdlDisplay}</span>
        <span class="lookup-stat-rank">${fmtRank(winRank)}</span>
      </div>
    </div>

    <div class="lookup-rank-note">Rankings are ${genderLabel} overall. Goals/Game &amp; Win % require ${STATS_MIN_RATE_APPS}+ games.</div>
  `;
}

function clearPlayerLookupProfile() {
  currentLookupPlayerName = null;
  const profileEl = document.getElementById('playerLookupProfile');
  if (profileEl) profileEl.style.display = 'none';
  renderPlayerLookupResults();
  const input = document.getElementById('playerLookupInput');
  if (input) input.focus();
}

function openLeaderboard() {
  const settings = document.getElementById('settingsModal');
  if (settings) settings.style.display = 'none';
  const lookup = document.getElementById('playerLookupModal');
  if (lookup) lookup.style.display = 'none';

  const modal = document.getElementById('leaderboardModal');
  if (!modal) return;
  modal.style.display = 'flex';
  renderLeaderboard();
}

function closeLeaderboard() {
  const modal = document.getElementById('leaderboardModal');
  if (modal) modal.style.display = 'none';
}

function getSelectedLeaderboardSeasons() {
  const pills = document.querySelectorAll('#lbSeasonPills .ch-season-pill.active');
  const picked = [];
  pills.forEach(p => {
    const s = p.dataset.season;
    if (s) picked.push(s);
  });
  return picked.length > 0 ? picked : [...ALL_SEASONS];
}

function toggleLeaderboardSeasonPill(btn) {
  if (!btn) return;
  const activePills = document.querySelectorAll('#lbSeasonPills .ch-season-pill.active');
  if (btn.classList.contains('active') && activePills.length <= 1) return; // keep at least 1 season selected
  btn.classList.toggle('active');
  renderLeaderboard();
}

function selectLeaderboardSeasons(mode) {
  const pills = document.querySelectorAll('#lbSeasonPills .ch-season-pill');
  pills.forEach(p => {
    const s = p.dataset.season || '';
    p.classList.toggle('active', mode === 'all' ? true : !isNonBucsSeason(s));
  });
  renderLeaderboard();
}

function renderLeaderboard() {
  const listEl = document.getElementById('leaderboardList');
  const noteEl = document.getElementById('lbMetaNote');
  const statEl = document.getElementById('lbStatSelect');
  const teamEl = document.getElementById('lbTeamSelect');
  if (!listEl) return;

  const stat = statEl ? statEl.value : 'goals';
  const teamScope = teamEl ? teamEl.value : 'all';
  const selectedSeasons = getSelectedLeaderboardSeasons();
  const seasonScope = selectedSeasons.length === ALL_SEASONS.length ? 'all' : selectedSeasons;
  const lookupSeason = selectedSeasons.length === 1 ? selectedSeasons[0] : 'all';

  let players = computeDirectoryStats(seasonScope, teamScope);

  let getter, tiebreak, formatter, subFormatter, note = 'Tap any player for full stats.';
  if (stat === 'goals') {
    players = players.filter(p => p.goalApps > 0 && p.goals > 0);
    getter = p => p.goals;
    tiebreak = p => p.gpg;
    formatter = p => `${p.goals}`;
    subFormatter = p => `${p.goalApps} games · ${p.gpg.toFixed(2)}/g`;
  } else if (stat === 'apps') {
    players = players.filter(p => p.apps > 0);
    getter = p => p.apps;
    tiebreak = p => p.wins;
    formatter = p => `${p.apps}`;
    subFormatter = p => `${p.wins}W–${p.draws}D–${p.losses}L`;
  } else if (stat === 'gpg') {
    players = players.filter(p => p.goalApps >= STATS_MIN_RATE_APPS && p.goals > 0);
    getter = p => p.gpg;
    tiebreak = p => p.goals;
    formatter = p => p.gpg.toFixed(2);
    subFormatter = p => `${p.goals} goals in ${p.goalApps} games`;
    note = `Minimum ${STATS_MIN_RATE_APPS} games with recorded scorers. Tap any player for full stats.`;
  } else if (stat === 'winPct') {
    players = players.filter(p => p.apps >= STATS_MIN_RATE_APPS);
    getter = p => p.winPct;
    tiebreak = p => p.apps;
    formatter = p => `${Math.round(p.winPct)}%`;
    subFormatter = p => `${p.wins}W–${p.draws}D–${p.losses}L (${p.apps} games)`;
    note = `Minimum ${STATS_MIN_RATE_APPS} games played. Tap any player for full stats.`;
  } else if (stat === 'wins') {
    players = players.filter(p => p.wins > 0);
    getter = p => p.wins;
    tiebreak = p => p.winPct;
    formatter = p => `${p.wins}`;
    subFormatter = p => `${Math.round(p.winPct)}% · ${p.apps} games`;
  }

  if (noteEl) noteEl.textContent = note;

  players.sort((a, b) => (getter(b) - getter(a)) || (tiebreak(b) - tiebreak(a)) || a.name.localeCompare(b.name));
  const top10 = players.slice(0, 10);

  if (top10.length === 0) {
    listEl.innerHTML = `<div class="stats-empty">No qualifying players for this filter${(stat === 'gpg' || stat === 'winPct') ? ` (min. ${STATS_MIN_RATE_APPS} games)` : ''}.</div>`;
    return;
  }

  let prevVal = null;
  let currentRank = 0;
  listEl.innerHTML = top10.map((p, idx) => {
    const val = getter(p);
    if (prevVal === null || Math.abs(val - prevVal) > 1e-9) {
      currentRank = idx + 1;
      prevVal = val;
    }
    return `
      <button type="button" class="stats-list-row" onclick="openPlayerLookup('${escHtml(p.name).replace(/'/g, "\\'")}', '${escHtml(lookupSeason)}')">
        <div class="stats-row-left">
          <span class="stats-rank">#${currentRank}</span>
          <div class="stats-name-wrap">
            <span class="stats-name">${escHtml(p.name)}</span>
            <span class="stats-sub">${escHtml(subFormatter(p))}</span>
          </div>
        </div>
        <div class="stats-val">${formatter(p)}</div>
      </button>
    `;
  }).join('');
}

// ==========================================================================
// CHALLENGE A TEAMMATE (6-DIGIT VERBAL CODE • 5 / 7 / 10-QUESTION SPRINT)
// 7 team presets × 127 non-empty season bitmasks (7 seasons) × 3 difficulties × 3 lengths = 8,001 combos
// floor(1,000,000 / 8,001) = 124 unique seeds per (team, custom seasons, difficulty, question count)
// ==========================================================================

const CHALLENGE_TEAM_PRESETS = [
  { label: 'All Squads', squads: ['Open 1', 'Open 2', 'Female 1', 'Female 2'], cat: 'mixed' },
  { label: "Men's / Open", squads: ['Open 1', 'Open 2'], cat: 'mens' },
  { label: "Women's", squads: ['Female 1', 'Female 2'], cat: 'womens' },
  { label: 'Open 1s', squads: ['Open 1'], cat: 'mens' },
  { label: 'Open 2s', squads: ['Open 2'], cat: 'mens' },
  { label: "Women's 1s", squads: ['Female 1'], cat: 'womens' },
  { label: "Women's 2s", squads: ['Female 2'], cat: 'womens' }
];

const CHALLENGE_SEASONS_BITS = [
  { bit: 1, full: '2026/27', short: '26/27' },
  { bit: 2, full: '2025/26', short: '25/26' },
  { bit: 4, full: '2024/25', short: '24/25' },
  { bit: 8, full: '2023/24', short: '23/24' },
  { bit: 16, full: '2022/23', short: '22/23' },
  { bit: 32, full: '2021/22', short: '21/22' },
  { bit: 64, full: 'EUSA 2023', short: 'EUSA 23' }
];

const CHALLENGE_DIFF_PRESETS = [
  { label: 'Easy', key: 'easy' },
  { label: 'Hard', key: 'hard' },
  { label: 'Increasing', key: 'increasing' }
];

const CHALLENGE_COUNT_PRESETS = [5, 7, 10];
const CHALLENGE_DEFAULT_COUNT_IDX = 2; // 10 questions

const CHALLENGE_SEASON_COMBOS = (1 << CHALLENGE_SEASONS_BITS.length) - 1; // 127 (bitmasks 1..127)
const CHALLENGE_DIFF_COUNT = CHALLENGE_DIFF_PRESETS.length; // 3
const CHALLENGE_LENGTH_COUNT = CHALLENGE_COUNT_PRESETS.length; // 3
const CHALLENGE_COMBO_COUNT = CHALLENGE_TEAM_PRESETS.length * CHALLENGE_SEASON_COMBOS * CHALLENGE_DIFF_COUNT * CHALLENGE_LENGTH_COUNT; // 8,001
const CHALLENGE_MAX_SEED = Math.floor(1000000 / CHALLENGE_COMBO_COUNT); // 124
let currentChallengeSeed = Math.floor(Math.random() * CHALLENGE_MAX_SEED);

function getChallengePersonalBest() {
  return parseInt(safeStorageGet('bristol_pb_challenge', '0'), 10) || 0;
}

function getSelectedChallengeSeasonMask() {
  const pills = document.querySelectorAll('#chSeasonPills .ch-season-pill.active');
  let mask = 0;
  pills.forEach(p => { mask |= parseInt(p.dataset.bit || '0', 10); });
  return mask > 0 ? mask : 63; // default all 6 BUCS seasons
}

function getSelectedChallengeCountIdx() {
  const active = document.querySelector('#chCountPills .ch-count-pill.active');
  const idx = active ? parseInt(active.dataset.countIdx || String(CHALLENGE_DEFAULT_COUNT_IDX), 10) : CHALLENGE_DEFAULT_COUNT_IDX;
  return (idx >= 0 && idx < CHALLENGE_LENGTH_COUNT) ? idx : CHALLENGE_DEFAULT_COUNT_IDX;
}

function selectChallengeCount(idx) {
  if (idx < 0 || idx >= CHALLENGE_LENGTH_COUNT) return;
  document.querySelectorAll('#chCountPills .ch-count-pill').forEach(btn => {
    btn.classList.toggle('active', parseInt(btn.dataset.countIdx || '-1', 10) === idx);
  });
  refreshGeneratedChallengeCode();
}

function toggleChallengeSeasonPill(btn) {
  if (!btn) return;
  const activePills = document.querySelectorAll('#chSeasonPills .ch-season-pill.active');
  if (btn.classList.contains('active') && activePills.length <= 1) return; // keep at least 1 season selected
  btn.classList.toggle('active');
  refreshGeneratedChallengeCode();
}

function selectAllChallengeSeasons() {
  document.querySelectorAll('#chSeasonPills .ch-season-pill').forEach(p => p.classList.add('active'));
  refreshGeneratedChallengeCode();
}

function decodeSeasonMask(mask) {
  const picked = CHALLENGE_SEASONS_BITS.filter(s => (mask & s.bit) !== 0);
  const seasons = picked.map(s => s.full);
  let label = 'All Seasons';
  if (mask === 63) {
    label = 'All BUCS Seasons';
  } else if (picked.length < CHALLENGE_SEASONS_BITS.length) {
    label = picked.map(s => s.short).join(', ');
  }
  return { seasons, label };
}

function encodeChallengeCode(teamIdx, seasonMask, diffIdx, countIdx, seed) {
  const sIdx = Math.max(0, Math.min(CHALLENGE_SEASON_COMBOS - 1, seasonMask - 1));
  const cIdx = (countIdx >= 0 && countIdx < CHALLENGE_LENGTH_COUNT) ? countIdx : CHALLENGE_DEFAULT_COUNT_IDX;
  const combo = (((teamIdx * CHALLENGE_SEASON_COMBOS + sIdx) * CHALLENGE_DIFF_COUNT + diffIdx) * CHALLENGE_LENGTH_COUNT) + cIdx;
  const num = (seed % CHALLENGE_MAX_SEED) * CHALLENGE_COMBO_COUNT + combo;
  const code6 = String(num).padStart(6, '0');
  return { code6, formatted: `${code6.slice(0, 3)}-${code6.slice(3)}` };
}

function decodeChallengeCode(raw) {
  const digits = String(raw || '').replace(/\D/g, '');
  if (digits.length !== 6) return null;
  const num = parseInt(digits, 10);
  if (isNaN(num) || num < 0 || num >= CHALLENGE_MAX_SEED * CHALLENGE_COMBO_COUNT) return null;
  const combo = num % CHALLENGE_COMBO_COUNT;
  const seed = Math.floor(num / CHALLENGE_COMBO_COUNT);
  const countIdx = combo % CHALLENGE_LENGTH_COUNT;
  const rem1 = Math.floor(combo / CHALLENGE_LENGTH_COUNT);
  const diffIdx = rem1 % CHALLENGE_DIFF_COUNT;
  const rem2 = Math.floor(rem1 / CHALLENGE_DIFF_COUNT);
  const sIdx = rem2 % CHALLENGE_SEASON_COMBOS;
  const teamIdx = Math.floor(rem2 / CHALLENGE_SEASON_COMBOS);
  const seasonMask = sIdx + 1;
  if (!CHALLENGE_TEAM_PRESETS[teamIdx] || !CHALLENGE_DIFF_PRESETS[diffIdx] || !CHALLENGE_COUNT_PRESETS[countIdx] || seasonMask < 1 || seasonMask > CHALLENGE_SEASON_COMBOS) {
    return null;
  }
  return {
    code6: digits,
    formatted: `${digits.slice(0, 3)}-${digits.slice(3)}`,
    teamIdx,
    seasonMask,
    diffIdx,
    countIdx,
    count: CHALLENGE_COUNT_PRESETS[countIdx],
    seed,
    team: CHALLENGE_TEAM_PRESETS[teamIdx],
    season: decodeSeasonMask(seasonMask),
    diff: CHALLENGE_DIFF_PRESETS[diffIdx]
  };
}

function switchChallengeTab(tab) {
  const isJoin = tab === 'join';
  const hostPanel = document.getElementById('challengeHostPanel');
  const joinPanel = document.getElementById('challengeJoinPanel');
  if (hostPanel) hostPanel.style.display = isJoin ? 'none' : 'flex';
  if (joinPanel) joinPanel.style.display = isJoin ? 'flex' : 'none';
  document.querySelectorAll('#challengeTabs .challenge-tab').forEach(btn => {
    const active = btn.dataset.tab === (isJoin ? 'join' : 'host');
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', active ? 'true' : 'false');
  });
  if (isJoin) {
    const joinInput = document.getElementById('challengeJoinInput');
    if (joinInput) setTimeout(() => joinInput.focus(), 40);
  }
}

function openChallengeModal(prefillCode = null) {
  const settings = document.getElementById('settingsModal');
  if (settings) settings.style.display = 'none';
  const modal = document.getElementById('challengeModal');
  if (!modal) return;
  const errEl = document.getElementById('challengeJoinError');
  if (errEl) errEl.style.display = 'none';
  const joinInput = document.getElementById('challengeJoinInput');
  if (joinInput) joinInput.value = prefillCode ? prefillCode : '';
  const chDiff = document.getElementById('chDiffSelect');
  if (chDiff) {
    const diffMap = { easy: '0', hard: '1', increasing: '2' };
    chDiff.value = diffMap[gameState.difficulty] || '2';
  }
  rerollChallengeCode();
  modal.style.display = 'flex';
  switchChallengeTab('join');
}

function closeChallengeModal() {
  const modal = document.getElementById('challengeModal');
  if (modal) modal.style.display = 'none';
}

function getRecentChallengeCodes() {
  try { return JSON.parse(localStorage.getItem('ubswpc_manup_recent') || '[]'); } catch (e) { return []; }
}

function recordRecentChallengeCode(code6) {
  try {
    const list = getRecentChallengeCodes().filter(c => c !== code6);
    list.unshift(code6);
    localStorage.setItem('ubswpc_manup_recent', JSON.stringify(list.slice(0, 60)));
  } catch (e) {}
}

function pickFreshChallengeSeed(teamIdx, seasonMask, diffIdx, countIdx = CHALLENGE_DEFAULT_COUNT_IDX) {
  const recent = new Set(getRecentChallengeCodes());
  for (let i = 0; i < 40; i++) {
    const candidate = Math.floor(Math.random() * CHALLENGE_MAX_SEED);
    const { code6 } = encodeChallengeCode(teamIdx, seasonMask, diffIdx, countIdx, candidate);
    if (!recent.has(code6)) return candidate;
  }
  return Math.floor(Math.random() * CHALLENGE_MAX_SEED);
}

function rerollChallengeCode() {
  const tIdx = parseInt((document.getElementById('chTeamSelect') || {}).value || '0', 10);
  const seasonMask = getSelectedChallengeSeasonMask();
  const dIdx = parseInt((document.getElementById('chDiffSelect') || {}).value || '2', 10);
  const cIdx = getSelectedChallengeCountIdx();
  currentChallengeSeed = pickFreshChallengeSeed(tIdx, seasonMask, dIdx, cIdx);
  refreshGeneratedChallengeCode();
}

function refreshGeneratedChallengeCode() {
  const tIdx = parseInt((document.getElementById('chTeamSelect') || {}).value || '0', 10);
  const seasonMask = getSelectedChallengeSeasonMask();
  const dIdx = parseInt((document.getElementById('chDiffSelect') || {}).value || '2', 10);
  const cIdx = getSelectedChallengeCountIdx();
  const { formatted } = encodeChallengeCode(tIdx, seasonMask, dIdx, cIdx, currentChallengeSeed);
  const el = document.getElementById('generatedChallengeCode');
  if (el) el.textContent = formatted;
}

function copyChallengeCode() {
  const el = document.getElementById('generatedChallengeCode');
  if (!el) return;
  const text = el.textContent.trim();
  const btn = document.getElementById('copyChallengeCodeBtn');
  copyTextToClipboard(
    text,
    () => {
      if (btn) {
        btn.textContent = 'Copied!';
        setTimeout(() => { btn.textContent = 'Copy Code'; }, 1800);
      }
    },
    () => {
      if (btn) {
        btn.textContent = 'Copy failed';
        setTimeout(() => { btn.textContent = 'Copy Code'; }, 1800);
      }
    }
  );
}

function copyChallengeLink() {
  const el = document.getElementById('generatedChallengeCode');
  if (!el) return;
  const code6 = el.textContent.replace(/\D/g, '');
  const baseUrl = window.location.origin + window.location.pathname;
  const link = `${baseUrl}?c=${code6}`;
  const btn = document.getElementById('copyChallengeLinkBtn');
  copyTextToClipboard(
    link,
    () => {
      if (btn) {
        btn.textContent = 'Link Copied!';
        setTimeout(() => { btn.textContent = 'Copy Link'; }, 1800);
      }
    },
    () => {
      if (btn) {
        btn.textContent = 'Copy failed';
        setTimeout(() => { btn.textContent = 'Copy Link'; }, 1800);
      }
    }
  );
}

function startCreatedChallenge() {
  const el = document.getElementById('generatedChallengeCode');
  if (!el) return;
  const code6 = el.textContent.replace(/\D/g, '');
  const errEl = document.getElementById('challengeJoinError');
  if (errEl) errEl.style.display = 'none';
  if (startChallengeSprint(code6)) {
    closeChallengeModal();
  }
}

function joinChallengeByCode() {
  const input = document.getElementById('challengeJoinInput');
  const errEl = document.getElementById('challengeJoinError');
  const decoded = decodeChallengeCode(input ? input.value : '');
  if (!decoded) {
    if (errEl) {
      errEl.textContent = 'Enter a valid 6-digit code (e.g. 482-915).';
      errEl.style.display = 'block';
    }
    return;
  }
  if (errEl) errEl.style.display = 'none';
  if (startChallengeSprint(decoded.code6)) {
    closeChallengeModal();
  }
}

function generateChallengeQuestions(decoded) {
  const saved = {
    seasons: gameState.activeSeasons,
    teams: gameState.activeTeams,
    players: gameState.filteredPlayers,
    filteredTeams: gameState.filteredTeams,
    sigs: gameState.recentQuestionSignatures,
    levelOverride: gameState.levelOverride
  };

  gameState.activeSeasons = [...decoded.season.seasons];
  gameState.activeTeams = [...decoded.team.squads];
  const dataset = buildDataset(gameState.activeSeasons, gameState.activeTeams);
  gameState.filteredPlayers = dataset.playerList;
  gameState.filteredTeams = dataset.teamList;
  gameState.recentQuestionSignatures = [];

  const players = gameState.filteredPlayers;
  const cat = decoded.team.cat;

  // All generators run with gameState.activeSeasons / activeTeams overridden from the 6-digit code
  // and recentQuestionSignatures cleared, so the output is 100% deterministic and strictly honours
  // the code's selected squads & seasons regardless of either player's personal Settings.
  const make = (t, rng) => ({
    total_caps_comparison: () => generateTotalCapsQuestion(players, rng, true),
    higher_peak_season: () => generateHigherPeakSeasonQuestion(players, rng, true),
    over_under_season_goals: () => generateOverUnderSeasonGoalsQuestion(players, rng, false, cat),
    squad_season_top_scorer: () => generateSquadSeasonTopScorerQuestion(rng, false, cat),
    squad_sorting: () => generateSquadSortingQuestion(players, rng, false, cat),
    dual_citizen: () => generateDualCitizenQuestion(players, rng, false, cat),
    game_top_scorer: () => generateGameTopScorerQuestion(rng, true, cat),
    single_game_peak: () => generateSingleGamePeakQuestion(rng, true, cat),
    missing_starter: () => generateMissingStarterQuestion(rng, false, cat),
    efficiency_benchmark: () => generateEfficiencyBenchmarkQuestion(players, rng, true),
    ordering: () => generateOrderingQuestion(players, rng, true),
    group_combined: () => generateGroupCombinedQuestion(players, rng),
    dynamic_duos: () => generateDynamicDuosQuestion(rng),
    squad_season_highest_gpg: () => generateSquadSeasonHighestGpgQuestion(rng, false, cat),
    stat_sheet_guess: () => generateStatSheetGuessQuestion(players, rng),
    head_to_head: () => generateHeadToHeadQuestion(players, rng, true),
    over_under_game_goals: () => generateOverUnderGameGoalsQuestion(rng, false, cat)
  }[t] || (() => null))();

  const pools = [
    ['head_to_head', 'total_caps_comparison', 'squad_season_top_scorer'],
    ['dynamic_duos', 'group_combined', 'dual_citizen'],
    ['game_top_scorer', 'missing_starter', 'single_game_peak'],
    ['higher_peak_season', 'over_under_season_goals', 'efficiency_benchmark'],
    ['ordering', 'squad_sorting', 'squad_season_highest_gpg'],
    ['stat_sheet_guess', 'head_to_head', 'total_caps_comparison'],
    ['missing_starter', 'over_under_game_goals', 'game_top_scorer'],
    ['dynamic_duos', 'ordering', 'group_combined'],
    ['efficiency_benchmark', 'higher_peak_season', 'squad_season_top_scorer'],
    ['stat_sheet_guess', 'ordering', 'head_to_head']
  ];

  const totalQ = decoded.count || 10;
  const easyEnd = totalQ === 5 ? 2 : (totalQ === 7 ? 2 : 3);
  const medEnd = totalQ === 5 ? 3 : (totalQ === 7 ? 5 : 7);

  const out = [];
  const usedSigs = new Set();
  try {
    for (let i = 0; i < totalQ; i++) {
      let lvl = decoded.diff.key;
      if (lvl === 'increasing') {
        lvl = i < easyEnd ? 'easy' : (i < medEnd ? 'medium' : 'hard');
      }
      gameState.levelOverride = lvl;
      const rng = createSeededRNG(getDailySeed(`challenge_${decoded.code6}_q${i}`));
      let q = null;
      const tryTypes = [...seededShuffle(pools[i % pools.length], rng), 'head_to_head', 'total_caps_comparison', 'ordering', 'stat_sheet_guess'];
      for (const t of tryTypes) {
        const cand = make(t, rng);
        if (cand && (!cand.signature || !usedSigs.has(cand.signature))) {
          q = cand;
          break;
        }
      }
      if (!q) q = generateHeadToHeadQuestion(players, rng, true) || generateTotalCapsQuestion(players, rng, true);
      if (q) {
        if (q.signature) usedSigs.add(q.signature);
        out.push(q);
      }
    }
  } finally {
    gameState.levelOverride = saved.levelOverride;
    gameState.activeSeasons = saved.seasons;
    gameState.activeTeams = saved.teams;
    gameState.filteredPlayers = saved.players;
    gameState.filteredTeams = saved.filteredTeams;
    gameState.recentQuestionSignatures = saved.sigs;
  }
  return out;
}

function startChallengeSprint(code6) {
  const decoded = decodeChallengeCode(code6);
  if (!decoded) return false;
  recordRecentChallengeCode(decoded.code6);

  const questions = generateChallengeQuestions(decoded);
  if (!questions || questions.length === 0) {
    const errEl = document.getElementById('challengeJoinError');
    if (errEl) {
      errEl.textContent = 'Not enough data for that team/season combination. Try another preset.';
      errEl.style.display = 'block';
    }
    return false;
  }

  gameState.gameMode = 'challenge';
  gameState.dailyState = {
    isChallenge: true,
    challengeRawCode: decoded.code6,
    challengeCode: decoded.formatted,
    challengeMeta: `${decoded.team.label} • ${decoded.season.label} • ${decoded.diff.label}`,
    questionIndex: 0,
    totalQuestions: questions.length,
    questions,
    score: 0,
    totalTimeMs: 0,
    results: []
  };

  gameState.currentStreak = 0;
  gameState.lives = 999;
  document.getElementById('homeScreen').style.display = 'none';
  const guessScreen = document.getElementById('guessScreen');
  if (guessScreen) guessScreen.style.display = 'none';
  const blitzScreen = document.getElementById('blitzScreen');
  if (blitzScreen) blitzScreen.style.display = 'none';
  const gridScreen = document.getElementById('gridScreen');
  if (gridScreen) gridScreen.style.display = 'none';
  document.getElementById('gameplayContainer').style.display = 'flex';
  const actionControlBar = document.getElementById('actionControlBar');
  if (actionControlBar) actionControlBar.style.display = 'flex';
  document.getElementById('hudStreak').textContent = '0 pts';
  document.getElementById('summaryPanel').style.display = 'none';
  const breakdownEl = document.getElementById('summaryBreakdown');
  if (breakdownEl) breakdownEl.style.display = 'none';
  updateSettingsVisibility();
  loadQuestion();
  return true;
}

function showChallengeResults() {
  if (gameState.dailyTimerInterval) {
    clearInterval(gameState.dailyTimerInterval);
    gameState.dailyTimerInterval = null;
  }
  const actionControlBar = document.getElementById('actionControlBar');
  const arena = document.getElementById('interactionArena');
  const summary = document.getElementById('summaryPanel');
  const promptSection = document.querySelector('#gameplayContainer .prompt-section');
  const milestoneSection = document.getElementById('milestoneTrackSection');
  const dailyStrip = document.getElementById('dailyTimerStrip');

  if (actionControlBar) actionControlBar.style.display = 'none';
  if (promptSection) promptSection.style.display = 'none';
  if (milestoneSection) milestoneSection.style.display = 'none';
  if (dailyStrip) dailyStrip.style.display = 'none';
  if (arena) {
    arena.innerHTML = '';
    arena.style.display = 'none';
  }

  const dState = gameState.dailyState;
  const totalQ = dState.totalQuestions || 10;
  const maxPts = totalQ * 100;
  const totalScore = dState.score;
  const correctCount = dState.results.filter(r => r.isCorrect).length;
  const totalTimeSec = dState.results.reduce((acc, r) => acc + (r.elapsed || 0), 0);
  const timeMin = Math.floor(totalTimeSec / 60);
  const timeSec = Math.round(totalTimeSec % 60);
  const timeFormatted = timeMin > 0 ? `${timeMin}m ${timeSec}s` : `${timeSec}s`;

  const prevBest = getChallengePersonalBest();
  if (totalScore > prevBest) {
    safeStorageSet('bristol_pb_challenge', totalScore);
  }
  updateTopRecordUI();
  updateHomeUI();

  const titleEl = document.getElementById('summaryTitle') || document.querySelector('#summaryPanel .summary-kicker');
  if (titleEl) titleEl.textContent = `Man Up · ${dState.challengeCode}`;

  const restartBtn = document.querySelector('#summaryPanel .summary-buttons button.outline-btn');
  if (restartBtn) restartBtn.textContent = 'New Code';

  document.getElementById('finalStreakDisplay').textContent = `${totalScore} / ${maxPts} pts`;
  document.getElementById('finalPbDisplay').textContent = `${correctCount}/${totalQ} correct · ${timeFormatted} · ${dState.challengeMeta}`;

  const baseUrl = window.location.origin + window.location.pathname;
  const shareUrl = `${baseUrl}?c=${dState.challengeRawCode}`;
  const recapLine = dState.results.map((r, i) => `Q${i + 1}: ${r.isCorrect ? `+${r.pts}` : '0'}`).join(' | ');
  const shareText = `UBSWPC Mastermind Man Up #${dState.challengeCode}\n${dState.challengeMeta}\nScore: ${totalScore}/${maxPts} (${correctCount}/${totalQ}) • ${timeFormatted}\n${recapLine}\nBeat my score: ${shareUrl}`;

  const breakdownEl = document.getElementById('summaryBreakdown');
  if (breakdownEl) {
    breakdownEl.style.display = 'flex';
    const rowsHtml = dState.results.map((r, i) => `
      <div class="challenge-breakdown-row">
        <span class="challenge-qnum">Q${i + 1}</span>
        <span class="challenge-qtext" title="${escHtml(r.prompt)}">${escHtml(r.prompt || `Question ${i + 1}`)}</span>
        <span class="challenge-qscore ${r.isCorrect ? 'correct' : 'incorrect'}">${r.isCorrect ? `+${r.pts}` : '0'}</span>
        <span class="challenge-qtime">${r.elapsed ? r.elapsed.toFixed(1) : '0.0'}s</span>
      </div>
    `).join('');

    breakdownEl.innerHTML = `
      <div class="challenge-results-list">${rowsHtml}</div>
      <div id="dailyShareText" style="display: none;"></div>
      <button type="button" class="challenge-copy-btn" onclick="copyDailyResults()" id="copyDailyBtn">Copy Result &amp; Code</button>
    `;
    const shareEl = document.getElementById('dailyShareText');
    if (shareEl) shareEl.textContent = shareText;
  }

  if (summary) {
    summary.classList.remove('endless-summary');
    summary.classList.add('challenge-summary');
    summary.style.display = 'flex';
  }
  updateSettingsVisibility();
}

// ==========================================================================
// 30-SECOND HIGHER / LOWER BLITZ
// Max time 30s • +2s correct • -5s wrong
// Stats: Goals, Games Played, Wins, Goals/Game (5+ apps), Win % (5+ apps)
// ==========================================================================

const BLITZ_MAX_TIME = 30.0;
const BLITZ_BONUS_SEC = 2.0;
const BLITZ_PENALTY_SEC = 5.0;
const BLITZ_STATS = [
  { key: 'goals', label: 'Who has more Career Goals?', filteredLabel: 'Who has more Goals?', isGoalStat: true, eligible: p => p.goalApps > 0, val: p => p.goals, fmt: p => `${p.goals}` },
  { key: 'apps', label: 'Who has more Games Played?', eligible: p => p.apps > 0, val: p => p.apps, fmt: p => `${p.apps}` },
  { key: 'wins', label: 'Who has more Career Wins?', filteredLabel: 'Who has more Wins?', eligible: p => p.apps > 0, val: p => p.wins, fmt: p => `${p.wins}` },
  { key: 'gpg', label: 'Who has a higher Goals / Game?', isGoalStat: true, eligible: p => p.goalApps >= STATS_MIN_RATE_APPS, val: p => parseFloat(p.gpg.toFixed(2)), fmt: p => p.gpg.toFixed(2) },
  { key: 'winPct', label: 'Who has a higher Win %?', eligible: p => p.apps >= STATS_MIN_RATE_APPS, val: p => Math.round(p.winPct), fmt: p => `${Math.round(p.winPct)}%` }
];

let blitzState = null;
let blitzTimerId = null;
let blitzRoundTimeoutId = null;
let blitzDeltaTimeoutId = null;
let blitzSessionSeq = 0;
let blitzLocked = false;

function formatBlitzSeasonScope(seasons) {
  const sorted = [...new Set(Array.isArray(seasons) ? seasons : [])].sort();
  if (sorted.length === 0) return 'All-Time';
  const allSorted = [...ALL_SEASONS].sort();
  if (allSorted.length > 0 && sorted.length === allSorted.length && allSorted.every(s => sorted.includes(s))) {
    return 'All-Time';
  }
  if (sorted.length === 1) return sorted[0];
  const idxs = sorted.map(s => allSorted.indexOf(s));
  const isContiguous = idxs.every(i => i >= 0) && (idxs[idxs.length - 1] - idxs[0] + 1 === sorted.length);
  if (isContiguous) return `${sorted[0]}–${sorted[sorted.length - 1]}`;
  return sorted.join(', ');
}

function formatSquadScopeSummary(teams) {
  const list = [...new Set(Array.isArray(teams) ? teams : [])];
  if (list.length === 0 || list.length === 4) return 'All Squads';
  const hasO1 = list.includes('Open 1');
  const hasO2 = list.includes('Open 2');
  const hasF1 = list.includes('Female 1');
  const hasF2 = list.includes('Female 2');
  if (list.length === 2 && hasO1 && hasO2) return 'Open 1s & 2s';
  if (list.length === 2 && hasF1 && hasF2) return "Women's 1s & 2s";
  if (list.length <= 2) return formatSquadShortList(list);
  return `${list.length} Squads`;
}

function getBlitzSquadLabel(gender, activeTeams) {
  const mine = (Array.isArray(activeTeams) ? activeTeams : [])
    .filter(t => gender === 'Female' ? t.startsWith('Female') : t.startsWith('Open'));
  if (mine.length === 1) return SQUAD_LABEL[mine[0]] || mine[0];
  return gender === 'Female' ? "Women's 1s & 2s" : 'Open 1s & 2s';
}

function getBlitzEffectiveSeasons(gender, activeSeasons, activeTeams, isGoalStat) {
  if (!isGoalStat) return activeSeasons;
  const recorded = activeSeasons.filter(s => {
    const d = SEASONS_DATA[seasonKeyMap[s]];
    return d && d.teams.some(t =>
      t.gender === gender && t.scorersRecorded && squadMatchesActive(t.name, activeTeams)
    );
  });
  return recorded.length > 0 ? recorded : activeSeasons;
}

function getBlitzPersonalBest() {
  return parseInt(safeStorageGet('bristol_pb_blitz', '0'), 10) || 0;
}

function stopBlitzTimer() {
  if (blitzTimerId) {
    clearInterval(blitzTimerId);
    blitzTimerId = null;
  }
  if (blitzRoundTimeoutId) {
    clearTimeout(blitzRoundTimeoutId);
    blitzRoundTimeoutId = null;
  }
  if (blitzDeltaTimeoutId) {
    clearTimeout(blitzDeltaTimeoutId);
    blitzDeltaTimeoutId = null;
  }
}

function startBlitzMode() {
  stopBlitzTimer();
  const activeSeasons = (Array.isArray(gameState.activeSeasons) && gameState.activeSeasons.length > 0)
    ? [...gameState.activeSeasons]
    : [...ALL_SEASONS];
  const activeTeams = (Array.isArray(gameState.activeTeams) && gameState.activeTeams.length > 0)
    ? [...gameState.activeTeams]
    : ['Open 1', 'Open 2', 'Female 1', 'Female 2'];

  const allowedGenders = [];
  if (activeTeams.some(t => t.startsWith('Open'))) allowedGenders.push('Open');
  if (activeTeams.some(t => t.startsWith('Female'))) allowedGenders.push('Female');
  if (allowedGenders.length === 0) return;

  const eligibleSet = new Set(computeDirectoryStats(activeSeasons, activeTeams).map(p => p.name.toLowerCase()));
  const allPlayers = computeDirectoryStats('all', activeTeams).filter(p => eligibleSet.has(p.name.toLowerCase()));
  if (allPlayers.length < 2) return;

  blitzLocked = false;
  blitzSessionSeq += 1;
  blitzState = {
    sessionId: blitzSessionSeq,
    allPlayers,
    activeSeasons: [...ALL_SEASONS],
    filterSeasons: activeSeasons,
    activeTeams,
    allowedGenders,
    timeLeft: BLITZ_MAX_TIME,
    score: 0,
    attempted: 0,
    currentStat: null,
    playerA: null,
    playerB: null,
    recentPairs: []
  };

  document.getElementById('homeScreen').style.display = 'none';
  document.getElementById('gameplayContainer').style.display = 'none';
  const guessScreen = document.getElementById('guessScreen');
  if (guessScreen) guessScreen.style.display = 'none';
  const gridScreen = document.getElementById('gridScreen');
  if (gridScreen) gridScreen.style.display = 'none';
  const blitzScreen = document.getElementById('blitzScreen');
  if (blitzScreen) blitzScreen.style.display = 'flex';
  document.getElementById('blitzPlayArea').style.display = 'flex';
  document.getElementById('blitzSummaryArea').style.display = 'none';
  updateSettingsVisibility();

  nextBlitzRound();
  updateBlitzHud();

  let lastTick = Date.now();
  blitzTimerId = setInterval(() => {
    const now = Date.now();
    const dt = (now - lastTick) / 1000;
    lastTick = now;
    if (!blitzState || blitzLocked) return;
    blitzState.timeLeft = Math.max(0, blitzState.timeLeft - dt);
    updateBlitzHud();
    if (blitzState.timeLeft <= 0) {
      endBlitzMode();
    }
  }, 100);
}

function updateBlitzHud() {
  if (!blitzState) return;
  const tEl = document.getElementById('blitzTimerVal');
  const sEl = document.getElementById('blitzScoreDisplay');
  const barEl = document.getElementById('blitzBarFill');
  if (tEl) tEl.textContent = `${blitzState.timeLeft.toFixed(1)}s`;
  if (sEl) sEl.textContent = `Score: ${blitzState.score}`;
  if (barEl) barEl.style.width = `${Math.max(0, Math.min(100, (blitzState.timeLeft / BLITZ_MAX_TIME) * 100))}%`;
}

function flashBlitzDelta(text, isPlus) {
  const el = document.getElementById('blitzDelta');
  if (!el) return;
  if (blitzDeltaTimeoutId) clearTimeout(blitzDeltaTimeoutId);
  el.textContent = text;
  el.className = `blitz-delta ${isPlus ? 'plus' : 'minus'}`;
  el.style.opacity = '1';
  blitzDeltaTimeoutId = setTimeout(() => {
    blitzDeltaTimeoutId = null;
    el.style.opacity = '0';
  }, 650);
}

function nextBlitzRound() {
  if (!blitzState) return;
  const statsShuffled = [...BLITZ_STATS].sort(() => Math.random() - 0.5);
  const genders = [...blitzState.allowedGenders].sort(() => Math.random() - 0.5);

  let chosenStat = null, pA = null, pB = null;
  for (const st of statsShuffled) {
    for (const g of genders) {
      const pool = blitzState.allPlayers.filter(p => p.gender === g && st.eligible(p));
      if (pool.length < 2) continue;
      const diff = gameState.difficulty || 'easy';
      const wantEasy = (diff === 'easy') || (diff === 'increasing' && blitzState.score < 5);
      const wantHard = (diff === 'hard') || (diff === 'increasing' && blitzState.score >= 10);

      for (let tries = 0; tries < 50; tries++) {
        const a = pool[Math.floor(Math.random() * pool.length)];
        const b = pool[Math.floor(Math.random() * pool.length)];
        if (a.name === b.name) continue;
        const vA = st.val(a);
        const vB = st.val(b);
        if (vA === vB) continue;
        const pairKey = `${st.key}|${[a.name, b.name].sort().join('|')}`;
        if (tries < 40 && blitzState.recentPairs.includes(pairKey)) continue;

        if (tries < 32) {
          const hi = Math.max(vA, vB);
          const lo = Math.min(vA, vB);
          const diffAbs = hi - lo;
          const ratio = lo > 0 ? hi / lo : 99;
          if (wantEasy) {
            const clearGap = (st.key === 'winPct') ? diffAbs >= 16 : (st.key === 'gpg' ? diffAbs >= 0.45 : (ratio >= 1.45 || diffAbs >= 5));
            if (!clearGap) continue;
          } else if (wantHard) {
            const tightGap = (st.key === 'winPct') ? diffAbs <= 18 : (st.key === 'gpg' ? diffAbs <= 0.6 : (ratio <= 1.65 || diffAbs <= 4));
            if (!tightGap) continue;
          }
        }

        chosenStat = st;
        pA = a;
        pB = b;
        blitzState.recentPairs.push(pairKey);
        if (blitzState.recentPairs.length > 30) blitzState.recentPairs.shift();
        break;
      }
      if (chosenStat) break;
    }
    if (chosenStat) break;
  }

  if (!chosenStat || !pA || !pB) {
    endBlitzMode();
    return;
  }

  blitzState.currentStat = chosenStat;
  blitzState.playerA = pA;
  blitzState.playerB = pB;

  const allSelected = ALL_SEASONS.length > 0 && ALL_SEASONS.every(s => (blitzState.filterSeasons || blitzState.activeSeasons).includes(s));
  const bannerText = chosenStat.label;
  const squadText = getBlitzSquadLabel(pA.gender, blitzState.activeTeams);
  const seasonText = allSelected ? 'All-Time Career' : `Career stats (players from ${seasonRangeLabel(blitzState.filterSeasons)})`;

  document.getElementById('blitzStatBanner').textContent = bannerText;
  document.getElementById('blitzScopeSub').textContent = `${squadText} · ${seasonText}${(chosenStat.key === 'gpg' || chosenStat.key === 'winPct') ? ` (min. ${STATS_MIN_RATE_APPS} games)` : ''}`;
  document.getElementById('blitzNameA').textContent = pA.name;
  document.getElementById('blitzSubA').textContent = formatSquadShortList(pA.squads);
  document.getElementById('blitzValA').textContent = '';

  document.getElementById('blitzNameB').textContent = pB.name;
  document.getElementById('blitzSubB').textContent = formatSquadShortList(pB.squads);
  document.getElementById('blitzValB').textContent = '';

  const cardA = document.getElementById('blitzCardA');
  const cardB = document.getElementById('blitzCardB');
  if (cardA) cardA.classList.remove('flash-correct', 'flash-wrong');
  if (cardB) cardB.classList.remove('flash-correct', 'flash-wrong');
  blitzLocked = false;
}

function answerBlitz(choice) {
  if (!blitzState || blitzLocked || blitzState.timeLeft <= 0) return;
  blitzLocked = true;

  const mySessionId = blitzState.sessionId;
  const st = blitzState.currentStat;
  const vA = st.val(blitzState.playerA);
  const vB = st.val(blitzState.playerB);
  const winnerSide = vA > vB ? 'A' : 'B';
  const isCorrect = (choice === winnerSide);

  blitzState.attempted += 1;
  document.getElementById('blitzValA').textContent = st.fmt(blitzState.playerA);
  document.getElementById('blitzValB').textContent = st.fmt(blitzState.playerB);

  const cardA = document.getElementById('blitzCardA');
  const cardB = document.getElementById('blitzCardB');
  const winnerCard = winnerSide === 'A' ? cardA : cardB;
  const chosenCard = choice === 'A' ? cardA : cardB;

  if (winnerCard) winnerCard.classList.add('flash-correct');
  if (!isCorrect && chosenCard) chosenCard.classList.add('flash-wrong');

  if (isCorrect) {
    blitzState.score += 1;
    blitzState.timeLeft = Math.min(BLITZ_MAX_TIME, blitzState.timeLeft + BLITZ_BONUS_SEC);
    flashBlitzDelta('+2s', true);
  } else {
    blitzState.timeLeft = Math.max(0, blitzState.timeLeft - BLITZ_PENALTY_SEC);
    flashBlitzDelta('-5s', false);
  }

  updateBlitzHud();

  if (blitzRoundTimeoutId) clearTimeout(blitzRoundTimeoutId);
  blitzRoundTimeoutId = setTimeout(() => {
    blitzRoundTimeoutId = null;
    if (!blitzState || blitzState.sessionId !== mySessionId) return;
    if (blitzState.timeLeft <= 0) {
      endBlitzMode();
    } else {
      nextBlitzRound();
    }
  }, isCorrect ? 850 : 1100);
}

function endBlitzMode() {
  stopBlitzTimer();
  if (!blitzState) return;
  const finalScore = blitzState.score;
  const attempted = blitzState.attempted;
  let pb = getBlitzPersonalBest();
  if (finalScore > pb) {
    pb = finalScore;
    safeStorageSet('bristol_pb_blitz', pb);
  }
  updateTopRecordUI();
  updateHomeUI();

  document.getElementById('blitzPlayArea').style.display = 'none';
  document.getElementById('blitzSummaryArea').style.display = 'flex';
  document.getElementById('blitzFinalScore').textContent = `Score: ${finalScore}`;
  document.getElementById('blitzFinalPb').textContent = `Personal Best: ${pb}`;
  const acc = attempted > 0 ? Math.round((finalScore / attempted) * 100) : 0;
  document.getElementById('blitzAccuracyLine').textContent = `${finalScore} of ${attempted} correct (${acc}%)`;
}

function exitBlitzMode() {
  stopBlitzTimer();
  blitzState = null;
  returnToHome();
}

// Close topmost open modal or overlay on Escape key
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const gridSearch = document.getElementById('gridSearchOverlay');
  const gridAnswers = document.getElementById('gridAnswersOverlay');
  if ((gridSearch && gridSearch.style.display !== 'none') || (gridAnswers && gridAnswers.style.display !== 'none')) {
    if (typeof closeGridOverlays === 'function') closeGridOverlays();
    return;
  }
  const modalClosers = [
    ['playerLookupModal', () => typeof closePlayerLookup === 'function' && closePlayerLookup()],
    ['leaderboardModal', () => typeof closeLeaderboard === 'function' && closeLeaderboard()],
    ['challengeModal', () => typeof closeChallengeModal === 'function' && closeChallengeModal()],
    ['missingDataModal', () => { const el = document.getElementById('missingDataModal'); if (el) el.style.display = 'none'; }],
    ['settingsModal', () => { const el = document.getElementById('settingsModal'); if (el) el.style.display = 'none'; }]
  ];
  for (const [id, closeFn] of modalClosers) {
    const el = document.getElementById(id);
    if (el && el.style.display !== 'none' && el.style.display !== '') {
      closeFn();
      return;
    }
  }
});

// Auto-open Challenge modal if page opened with ?c=XXXXXX
(function checkChallengeUrlParam() {
  try {
    const params = new URLSearchParams(window.location.search);
    const c = params.get('c');
    if (c) {
      const decoded = decodeChallengeCode(c);
      if (decoded) {
        window.addEventListener('DOMContentLoaded', () => {
          setTimeout(() => openChallengeModal(decoded.formatted), 150);
        });
      }
    }
  } catch (e) {}
})();


// iOS Safari guard: prevent page getting stuck scrolled behind the status bar after banners/keyboard dismiss
(function initMobileViewportReset() {
  const snapTop = () => {
    if (window.innerWidth <= 600 && (window.scrollY !== 0 || window.scrollX !== 0)) {
      window.scrollTo(0, 0);
    }
  };
  window.addEventListener('scroll', snapTop, { passive: true });
  window.addEventListener('pageshow', () => setTimeout(snapTop, 50));
  window.addEventListener('focusout', () => setTimeout(snapTop, 80));
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', snapTop);
    window.visualViewport.addEventListener('scroll', snapTop);
  }
})();
