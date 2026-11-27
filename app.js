// UNIVERSITY OF BRISTOL WATER POLO — STATISTICAL ASSESSMENT ENGINE
// 100% PURE DYNAMIC GENERATION DERIVED DIRECTLY FROM SCRAPED SEASONS_DATA

let gameState = {
  gameMode: 'milestones', // 'milestones', 'endless', or 'daily'
  activeSeasons: ['2026/27', '2025/26', '2024/25', '2023/24', '2022/23'],
  activeTeams: ['Open 1', 'Open 2', 'Female 1', 'Female 2'],
  statlineShowTeams: true,
  graphicsStyle: 'classic',
  theme: 'light',
  nightMode: false,
  difficulty: 'easy', // 'easy', 'hard', 'increasing'
  dailyCategory: localStorage.getItem('bristol_daily_category') || 'mixed', // 'mixed', 'mens', 'womens'
  allowedQTypes: [
    'game_top_scorer',
    'higher_peak_season',
    'single_game_peak',
    'head_to_head',
    'squad_season_top_scorer',
    'squad_season_highest_gpg',
    'efficiency_benchmark',
    'fixture_high_scorer',
    'total_caps_comparison',
    'century_milestone_race',
    'season_scoring_jump',
    'stat_sheet_guess',
    'squad_sorting',
    'ordering',
    'group_combined',
    'season_peak',
    'match_trivia',
    'team_goal_differential',
    'team_opponent',
    'squad_season_winrate',
    'missing_starter',
    'dual_citizen',
    'over_under_season_goals',
    'over_under_game_goals'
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
  if (MATCH_STATS.milestones) {
    Object.values(MATCH_STATS.milestones).forEach(targetList => {
      if (typeof targetList === 'object' && targetList !== null) {
        Object.values(targetList).forEach(p => {
          if (p && p.player) p.player = toTitleCase(p.player);
          if (p && p.name) p.name = toTitleCase(p.name);
        });
      }
    });
  }
}
normalizeMatchStatsNames();

// THEME (LIGHT / DARK / MAROON) & GRAPHICS STYLE (CLASSIC VS MODERN VS ACCESSIBILITY)
function initThemeAndGraphics() {
  const savedGraphics = localStorage.getItem('bristol_waterpolo_graphics') || 'classic';
  const savedTheme = localStorage.getItem('bristol_waterpolo_theme') || 'maroon';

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

function setColorTheme(theme, save = true) {
  const validTheme = (theme === 'dark') ? 'dark' : ((theme === 'maroon') ? 'maroon' : 'light');
  gameState.theme = validTheme;
  gameState.nightMode = (validTheme === 'dark');

  document.body.classList.remove('dark-mode', 'theme-maroon');
  if (gameState.graphicsStyle !== 'accessibility') {
    if (validTheme === 'dark') {
      document.body.classList.add('dark-mode');
    } else if (validTheme === 'maroon') {
      document.body.classList.add('theme-maroon');
    }
  }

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
    localStorage.setItem('bristol_waterpolo_theme', validTheme);
  }
}

function setGraphicsStyle(style, save = true) {
  const validStyle = (style === 'modern') ? 'modern' : ((style === 'accessibility' || style === 'accesibility') ? 'accessibility' : 'classic');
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
    const activeTheme = localStorage.getItem('bristol_waterpolo_theme') || 'maroon';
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
    localStorage.setItem('bristol_waterpolo_graphics', validStyle);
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
  loadHighScores();
  updateTopRecordUI();
  updateHomeUI();
  applyFiltersLive(false); // prepare dataset without auto-starting question
  updateSettingsVisibility();
});

function loadHighScores() {
  const endless = localStorage.getItem('bristol_waterpolo_record_endless');
  const milestones = localStorage.getItem('bristol_waterpolo_record_milestones');
  const daily = localStorage.getItem('bristol_waterpolo_record_daily');
  // Legacy migration if exists
  const legacy = localStorage.getItem('bristol_waterpolo_record');

  gameState.highScores.endless = endless ? parseInt(endless, 10) || 0 : (legacy ? parseInt(legacy, 10) || 0 : 0);
  gameState.highScores.milestones = milestones ? parseInt(milestones, 10) || 0 : 0;
  gameState.highScores.daily = daily ? parseInt(daily, 10) || 0 : 0;
}

function saveHighScoreForActiveMode(score) {
  const mode = gameState.gameMode;
  if (score > gameState.highScores[mode]) {
    gameState.highScores[mode] = score;
    localStorage.setItem(`bristol_waterpolo_record_${mode}`, score);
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
  const firstScore = localStorage.getItem(`bristol_daily_first_score_${dStr}_${cat}`);
  if (firstScore !== null && firstScore !== undefined) {
    return parseInt(firstScore, 10);
  }
  // Fallback to existing daily score key if already recorded
  const legacyScore = localStorage.getItem(`bristol_daily_score_${dStr}_${cat}`);
  if (legacyScore !== null && legacyScore !== undefined) {
    return parseInt(legacyScore, 10);
  }
  return null;
}

function getDailyAttemptsCount(dateStr, category) {
  const cat = category || gameState.dailyCategory || 'mixed';
  const dStr = dateStr || getDailyDateStr();
  const attempts = localStorage.getItem(`bristol_daily_attempts_${dStr}_${cat}`);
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
  try {
    localStorage.setItem('bristol_daily_category', cat);
  } catch (e) {}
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

  const currentRecord = gameState.highScores[mode] || 0;
  if (el) el.textContent = currentRecord;
  if (label) {
    label.textContent = mode === 'milestones' ? 'Best (Milestones)' : 'Best (Endless)';
  }
}

function updateHomeUI() {
  const mode = gameState.gameMode;
  
  const modeRadio = document.querySelector(`input[name="gameMode"][value="${mode}"]`);
  if (modeRadio) modeRadio.checked = true;

  const diffRadio = document.querySelector(`input[name="difficulty"][value="${gameState.difficulty}"]`);
  if (diffRadio) diffRadio.checked = true;

  const catRadio = document.querySelector(`input[name="dailyCategory"][value="${gameState.dailyCategory || 'mixed'}"]`);
  if (catRadio) catRadio.checked = true;

  const diffRow = document.getElementById('homeDifficultyRow');
  const catRow = document.getElementById('homeDailyCategoryRow');
  const diffDiv = document.getElementById('homeDifficultyDivider');

  if (diffRow) diffRow.style.display = (mode === 'daily') ? 'none' : 'block';
  if (catRow) catRow.style.display = (mode === 'daily') ? 'block' : 'none';
  if (diffDiv) diffDiv.style.display = 'block';

  const recordVal = document.getElementById('homeRecordVal');
  if (recordVal) {
    if (mode === 'daily') {
      const cat = gameState.dailyCategory || 'mixed';
      const firstScore = getDailyFirstAttemptScore(getDailyDateStr(), cat);
      const attempts = getDailyAttemptsCount(getDailyDateStr(), cat);
      if (firstScore !== null) {
        recordVal.textContent = `${firstScore}/500 (1st Attempt${attempts > 1 ? ` • Replayed ${attempts - 1}x` : ''})`;
      } else {
        recordVal.textContent = `No attempts yet`;
      }
    } else {
      recordVal.textContent = gameState.highScores[mode] || 0;
    }
  }

  const scopeVal = document.getElementById('homeScopeVal');
  if (scopeVal) {
    if (mode === 'daily') {
      const cat = gameState.dailyCategory || 'mixed';
      const catName = cat === 'mens' ? "Men's Squads" : (cat === 'womens' ? "Women's Squads" : "All Squads (Mixed)");
      scopeVal.textContent = `Daily Quiz • ${catName}`;
    } else {
      const earliest = getEarliestSeasonLabel(gameState.activeSeasons);
      const squadCount = gameState.activeTeams.length === 4 ? 'All Squads' : `${gameState.activeTeams.length} Squads`;
      scopeVal.textContent = `Since ${earliest} • ${squadCount}`;
    }
  }

  const startBtn = document.querySelector('.home-start-btn') || document.querySelector('#homeScreen .primary-btn') || document.getElementById('pressToStartBtn');
  if (startBtn) {
    startBtn.textContent = (mode === 'daily') ? 'Start Daily Quiz' : 'Press to Start';
  }
}

// NAVIGATION: HOME <-> GAMEPLAY
function updateSettingsVisibility() {
  const sBtn = document.getElementById('settingsToggleBtn');
  const homeScreen = document.getElementById('homeScreen');
  const summaryPanel = document.getElementById('summaryPanel');

  const isHome = homeScreen && homeScreen.style.display !== 'none';
  const isSummary = summaryPanel && summaryPanel.style.display !== 'none';

  if (sBtn) {
    sBtn.style.display = (isHome || isSummary) ? 'inline-flex' : 'none';
  }
}

function startGame() {
  if (gameState.gameMode === 'daily') {
    const modal = document.getElementById('settingsModal');
    if (modal) modal.style.display = 'none';
    const homeError = document.getElementById('homeSelectionError');
    if (homeError) homeError.style.display = 'none';
    document.getElementById('homeScreen').style.display = 'none';
    document.getElementById('gameplayContainer').style.display = 'block';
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
  document.getElementById('gameplayContainer').style.display = 'block';
  restartGame();
  updateSettingsVisibility();
}

function returnToHome() {
  document.getElementById('gameplayContainer').style.display = 'none';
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
    // Closed by default when opened
    const qtypesArea = document.getElementById('qtypesExpandableArea');
    const qtypesBtn = document.getElementById('qtypesToggleBtn');
    if (qtypesArea) qtypesArea.style.display = 'none';
    if (qtypesBtn) qtypesBtn.textContent = 'Expand';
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
  if (seasons.includes('2022/23')) return '2022/23';
  if (seasons.includes('2023/24')) return '2023/24';
  if (seasons.includes('2024/25')) return '2024/25';
  if (seasons.includes('2025/26')) return '2025/26';
  return '2026/27';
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

  updateHomeUI();

  if (autoLoad && document.getElementById('gameplayContainer').style.display !== 'none') {
    if (!gameState.currentQuestion || gameState.isAnswered) {
      loadQuestion();
    }
  }
  return true;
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

const seasonKeyMap = {
  '2022/23': '2022-23',
  '2023/24': '2023-24',
  '2024/25': '2024-25',
  '2025/26': '2025-26',
  '2026/27': '2026-27'
};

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

  const playerMap = new Map();
  const teamList = [];

  selectedSeasons.forEach(sName => {
    const sKey = seasonKeyMap[sName];
    if (typeof SEASONS_DATA === 'undefined' || !SEASONS_DATA[sKey]) return;
    const seasonObj = SEASONS_DATA[sKey];

    seasonObj.teams.forEach(tm => {
      if (teamMatches(tm.name)) {
        teamList.push({
          season: sName,
          standardSquad: standardizeSquad(tm.name),
          ...tm
        });
      }
    });

    seasonObj.players.forEach(p => {
      // Standardize gender across all seasons: Treat Men/Open as 'Open', Women/Female as 'Female'
      const rawGender = p.gender || '';
      const isFemale = (rawGender.toLowerCase() === 'women' || rawGender.toLowerCase() === 'female');
      const stdGender = isFemale ? 'Female' : 'Open';

      // Strict gender guard: Women do not play open games, men/open do not play women's games
      const matchingSquads = p.teams.filter(teamMatches).map(standardizeSquad).filter(sq => {
        if (stdGender === 'Female' && (sq === 'Open 1' || sq === 'Open 2')) return false;
        if (stdGender === 'Open' && (sq === "Women's 1" || sq === "Women's 2")) return false;
        return true;
      });
      if (matchingSquads.length === 0) return;

      const titleCasedName = toTitleCase(p.name);
      const normKey = titleCasedName.toLowerCase();
      const pSquadGoals = p.squadGoals ? { ...p.squadGoals } : {};
      const pSquadApps = p.squadAppearances ? { ...p.squadAppearances } : {};

      if (!playerMap.has(normKey)) {
        playerMap.set(normKey, {
          name: titleCasedName,
          gender: stdGender,
          seasons: [sName],
          teams: [...new Set(matchingSquads)],
          appearances: p.appearances,
          goals: p.goals,
          wins: p.wins,
          draws: p.draws,
          losses: p.losses,
          squadGoals: { ...pSquadGoals },
          squadAppearances: { ...pSquadApps },
          perSeason: {
            [sName]: {
              appearances: p.appearances,
              goals: p.goals,
              wins: p.wins,
              losses: p.losses,
              teams: matchingSquads,
              squadGoals: { ...pSquadGoals },
              squadAppearances: { ...pSquadApps }
            }
          }
        });
      } else {
        const ex = playerMap.get(normKey);
        if (!ex.seasons.includes(sName)) ex.seasons.push(sName);
        matchingSquads.forEach(t => {
          if (!ex.teams.includes(t)) ex.teams.push(t);
        });
        ex.appearances += p.appearances;
        ex.goals += p.goals;
        ex.wins += p.wins;
        ex.draws += p.draws;
        ex.losses += p.losses;
        if (!ex.squadGoals) ex.squadGoals = {};
        if (!ex.squadAppearances) ex.squadAppearances = {};
        Object.entries(pSquadGoals).forEach(([sq, val]) => {
          ex.squadGoals[sq] = (ex.squadGoals[sq] || 0) + val;
        });
        Object.entries(pSquadApps).forEach(([sq, val]) => {
          ex.squadAppearances[sq] = (ex.squadAppearances[sq] || 0) + val;
        });
        ex.perSeason[sName] = {
          appearances: p.appearances,
          goals: p.goals,
          wins: p.wins,
          losses: p.losses,
          teams: matchingSquads,
          squadGoals: { ...pSquadGoals },
          squadAppearances: { ...pSquadApps }
        };
      }
    });
  });

  const playerList = Array.from(playerMap.values()).map(p => {
    const gpa = p.appearances > 0 ? (p.goals / p.appearances) : 0;
    const winRatio = p.appearances > 0 ? (p.wins / p.appearances) : 0;
    return {
      ...p,
      goalsPerAppearance: parseFloat(gpa.toFixed(3)),
      winRatio: parseFloat(winRatio.toFixed(3))
    };
  });

  return { playerList, teamList };
}

// --------------------------------------------------------------------------
// QUESTION DIFFICULTY TUNER & PROGRESSION
// --------------------------------------------------------------------------

function getDiffTolerance(statType) {
  let mode = gameState.difficulty;

  // In Milestones mode: question difficulty scales automatically within the interval!
  if (gameState.gameMode === 'milestones') {
    const progress = gameState.milestoneState.intervalProgress;
    const length = gameState.milestoneState.intervalLength;
    if (progress === 0) {
      mode = 'easy';
    } else if (progress === length - 1) {
      mode = 'hard'; // Tough question right before the heart!
    } else {
      mode = 'medium';
    }
  } else if (mode === 'increasing') {
    const streak = gameState.currentStreak;
    if (streak < 3) mode = 'easy';
    else if (streak < 7) mode = 'medium';
    else mode = 'hard';
  }

  if (statType === 'goals') {
    return mode === 'hard' ? 4 : (mode === 'medium' ? 8 : 9999);
  } else if (statType === 'appearances' || statType === 'wins' || statType === 'losses') {
    return mode === 'hard' ? 3 : (mode === 'medium' ? 6 : 9999);
  } else if (statType === 'goalsPerAppearance' || statType === 'winRatio') {
    return mode === 'hard' ? 0.35 : (mode === 'medium' ? 0.70 : 9999);
  } else if (statType === 'group_goals') {
    return mode === 'hard' ? 5 : (mode === 'medium' ? 10 : 25);
  }
  return 9999;
}

// --------------------------------------------------------------------------
// QUESTION GENERATORS (100% STATISTICALLY RIGOROUS & SPECIFIC)
// --------------------------------------------------------------------------

// 1. Dynamic Head-to-Head: Compare two players across selected scope
function generateHeadToHeadQuestion(players) {
  if (players.length < 2) return null;

  const earliest = getEarliestSeasonLabel(gameState.activeSeasons);

  const stats = [
    { key: 'goals', label: 'total goals scored', unit: 'goals', prompt: 'Who recorded more total goals scored?', formatter: v => `${v} goals` },
    { key: 'appearances', label: 'official match appearances', unit: 'caps', prompt: 'Who recorded more official BUCS appearances?', formatter: v => `${v} appearances` },
    { key: 'wins', label: 'matches won', unit: 'wins', prompt: 'Who played in more total match victories?', formatter: v => `${v} wins` },
    { key: 'losses', label: 'matches lost', unit: 'losses', prompt: 'Who played in more match defeats?', formatter: v => `${v} losses` },
    { key: 'goalsPerAppearance', label: 'average goals scored per match', unit: 'goals/match', prompt: 'Who recorded a higher average goals-per-match ratio?', formatter: v => `${v.toFixed(2)} goals / match` },
    { key: 'winRatio', label: 'match win percentage', unit: '%', prompt: 'Who holds a higher individual match win percentage?', formatter: v => `${(v * 100).toFixed(1)}% win rate` }
  ];

  const chosenStat = stats[Math.floor(Math.random() * stats.length)];
  const maxDiff = getDiffTolerance(chosenStat.key);

  const shuffled = [...players].sort(() => 0.5 - Math.random());
  
  for (let i = 0; i < shuffled.length - 1; i++) {
    for (let j = i + 1; j < shuffled.length; j++) {
      const p1 = shuffled[i];
      const p2 = shuffled[j];

      // Strict gender guard: Never compare across Open and Women's squads
      if (p1.gender !== p2.gender) continue;

      const v1 = p1[chosenStat.key];
      const v2 = p2[chosenStat.key];

      if (v1 !== v2) {
        const diff = Math.abs(v1 - v2);
        if (diff <= maxDiff) {
          const sig = `h2h_${[p1.name, p2.name].sort().join('_')}_${chosenStat.key}`;
          if (gameState.recentQuestionSignatures.includes(sig)) continue;

          const winnerIndex = v1 > v2 ? 0 : 1;
          const genderScope = p1.gender === 'Open' ? 'Open Squads' : "Women's Squads";
          return {
            signature: sig,
            type: 'head_to_head',
            category: 'Player Comparison',
            prompt: chosenStat.prompt,
            context: `${genderScope} • Aggregated BUCS data recorded since the ${earliest} season`,
            options: [
              {
                title: toTitleCase(p1.name),
                subtitle: p1.teams.join(', '),
                val: v1,
                displayVal: chosenStat.formatter(v1)
              },
              {
                title: toTitleCase(p2.name),
                subtitle: p2.teams.join(', '),
                val: v2,
                displayVal: chosenStat.formatter(v2)
              }
            ],
            correctIndex: winnerIndex,
            explanation: `${v1 > v2 ? toTitleCase(p1.name) : toTitleCase(p2.name)} (${chosenStat.formatter(Math.max(v1, v2))}) recorded more than ${v1 > v2 ? toTitleCase(p2.name) : toTitleCase(p1.name)} (${chosenStat.formatter(Math.min(v1, v2))}).`
          };
        }
      }
    }
  }
  return null;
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
  const allSeasons = (category === 'womens')
    ? ['2026/27', '2025/26', '2024/25', '2023/24']
    : ['2026/27', '2025/26', '2024/25', '2023/24', '2022/23'];
  const candidateSquadKeys = isDaily ? allSquadKeys : gameState.activeTeams.filter(t => squadDisplayMap[t]);
  const candidateSeasons = isDaily ? allSeasons : [...gameState.activeSeasons];
  if (candidateSquadKeys.length === 0 || candidateSeasons.length === 0) return null;

  const shuffledSquads = seededShuffle(candidateSquadKeys, rng);
  const shuffledSeasons = seededShuffle(candidateSeasons, rng);

  for (const squadKey of shuffledSquads) {
    const squadInfo = squadDisplayMap[squadKey];
    for (const seasonName of shuffledSeasons) {
      const sKey = seasonKeyMap[seasonName] || seasonName;
      const sData = SEASONS_DATA[sKey];
      if (!sData || !sData.players) continue;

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
        prompt: `Which of these four players scored the most goals for the ${squadInfo.short} in ${shortSeason}?`,
        context: `${squadInfo.full} • Official BUCS statistics for the ${seasonName} campaign`,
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
  const allSeasons = (category === 'womens')
    ? ['2026/27', '2025/26', '2024/25', '2023/24']
    : ['2026/27', '2025/26', '2024/25', '2023/24', '2022/23'];
  const candidateSquadKeys = isDaily ? allSquadKeys : gameState.activeTeams.filter(t => squadDisplayMap[t]);
  const candidateSeasons = isDaily ? allSeasons : [...gameState.activeSeasons];
  if (candidateSquadKeys.length === 0 || candidateSeasons.length === 0) return null;

  const shuffledSquads = seededShuffle(candidateSquadKeys, rng);
  const shuffledSeasons = seededShuffle(candidateSeasons, rng);

  for (const squadKey of shuffledSquads) {
    const squadInfo = squadDisplayMap[squadKey];
    for (const seasonName of shuffledSeasons) {
      const sKey = seasonKeyMap[seasonName] || seasonName;
      const sData = SEASONS_DATA[sKey];
      if (!sData || !sData.players) continue;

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
        const appsForSquad = (p.squadAppearances && p.squadAppearances[squadKey] !== undefined) ? p.squadAppearances[squadKey] : p.appearances;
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
        context: `${squadInfo.full} • Minimum 2 appearances • Official BUCS ${seasonName} campaign`,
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
function generateEfficiencyBenchmarkQuestion(players, rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (!players || players.length < 2) return null;
  const allSeasons = (category === 'womens')
    ? ['2026/27', '2025/26', '2024/25', '2023/24']
    : ['2026/27', '2025/26', '2024/25', '2023/24', '2022/23'];
  const candidateSeasons = isDaily ? allSeasons : [...gameState.activeSeasons];
  const shuffledSeasons = seededShuffle(candidateSeasons, rng);

  for (const sName of shuffledSeasons) {
    const candidates = [];
    players.forEach(p => {
      if (isDaily) {
        if (category === 'mens' && p.gender !== 'Open') return;
        if (category === 'womens' && p.gender !== 'Female') return;
      }
      const sStat = p.perSeason && p.perSeason[sName];
      if (sStat && sStat.appearances >= 2 && sStat.goals >= 1) {
        const gpg = sStat.goals / sStat.appearances;
        candidates.push({
          name: p.name,
          gender: p.gender,
          teams: sStat.teams && sStat.teams.length > 0 ? sStat.teams : p.teams,
          appearances: sStat.appearances,
          goals: sStat.goals,
          gpg: parseFloat(gpg.toFixed(3)),
          displayGpg: gpg.toFixed(2)
        });
      }
    });

    if (candidates.length < 2) continue;
    const shuffled = seededShuffle(candidates, rng);

    for (let i = 0; i < shuffled.length - 1; i++) {
      for (let j = i + 1; j < shuffled.length; j++) {
        const p1 = shuffled[i];
        const p2 = shuffled[j];
        if (p1.gender !== p2.gender) continue;
        if (p1.gpg === p2.gpg) continue;

        const sig = `eff_bench_${sName}_${[p1.name, p2.name].sort().join('_')}`;
        if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

        const winner = p1.gpg > p2.gpg ? 0 : 1;
        const genderScope = p1.gender === 'Open' ? 'Open Squads' : "Women's Squads";

        return {
          signature: sig,
          type: 'head_to_head',
          category: 'Scoring Efficiency',
          prompt: `Who recorded a higher goals-per-game average during the ${sName} campaign?`,
          context: `${genderScope} • Minimum 2 match caps in ${sName}`,
          options: [
            {
              title: toTitleCase(p1.name),
              subtitle: p1.teams.join(', '),
              val: p1.gpg,
              displayVal: `${p1.displayGpg} goals/game (${p1.goals} goals, ${p1.appearances} caps)`
            },
            {
              title: toTitleCase(p2.name),
              subtitle: p2.teams.join(', '),
              val: p2.gpg,
              displayVal: `${p2.displayGpg} goals/game (${p2.goals} goals, ${p2.appearances} caps)`
            }
          ],
          correctIndex: winner,
          explanation: `${winner === 0 ? toTitleCase(p1.name) : toTitleCase(p2.name)} (${winner === 0 ? p1.displayGpg : p2.displayGpg} gpg) held a higher scoring rate than ${winner === 0 ? toTitleCase(p2.name) : toTitleCase(p1.name)} (${winner === 0 ? p2.displayGpg : p1.displayGpg} gpg) in ${sName}.`
        };
      }
    }
  }
  return null;
}

// Idea 3: "Matchday Mastermind" (Quad Choice: Highest Scoring Single Fixture)
function generateFixtureHighScorerQuestion(rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;

  const verifiedFixtures = [
    { id: "fx_m2_aber_2023", team: "Bristol Men's 2nd Team", goals: 34, opp: "Aberystwyth Men's 1", date: "04 Mar 2023", ha: "H", score: "34 - 2 (Win)", desc: "34 Goals vs Aberystwyth (2023)" },
    { id: "fx_w1_cardiff_2023", team: "Bristol Women's 1st Team", goals: 29, opp: "Cardiff Women's 1st Team", date: "22 Nov 2023", ha: "H", score: "29 - 12 (Win)", desc: "29 Goals vs Cardiff (2023)" },
    { id: "fx_m1_imperial_2022", team: "Bristol Men's 1st Team", goals: 28, opp: "Imperial Men's 1", date: "23 Oct 2022", ha: "A", score: "28 - 12 (Win)", desc: "28 Goals at Imperial (2022)" },
    { id: "fx_m1_oxford_2022", team: "Bristol Men's 1st Team", goals: 24, opp: "Oxford Men's 1", date: "15 Oct 2022", ha: "H", score: "24 - 15 (Win)", desc: "24 Goals vs Oxford (2022)" },
    { id: "fx_m1_cardiff_2022", team: "Bristol Men's 1st Team", goals: 23, opp: "Cardiff Men's 1", date: "09 Nov 2022", ha: "H", score: "23 - 5 (Win)", desc: "23 Goals vs Cardiff (2022)" },
    { id: "fx_m1_kings_2022", team: "Bristol Men's 1st Team", goals: 22, opp: "King's College Men's 1", date: "26 Oct 2022", ha: "H", score: "22 - 8 (Win)", desc: "22 Goals vs King's (2022)" },
    { id: "fx_f1_exeter_2025", team: "Bristol Women's 1st Team", goals: 22, opp: "Exeter Women's 1st Team", date: "22 Oct 2025", ha: "H", score: "22 - 7 (Win)", desc: "22 Goals vs Exeter (2025)" },
    { id: "fx_m2_bath_2022", team: "Bristol Men's 2nd Team", goals: 20, opp: "Bath Men's 2", date: "05 Nov 2022", ha: "A", score: "20 - 7 (Win)", desc: "20 Goals at Bath (2022)" },
    { id: "fx_m1_kings_a_2022", team: "Bristol Men's 1st Team", goals: 20, opp: "King's College Men's 1", date: "04 Dec 2022", ha: "A", score: "20 - 10 (Win)", desc: "20 Goals at King's (2022)" },
    { id: "fx_o1_cardiff_2026", team: "Bristol Open 1st Team", goals: 19, opp: "Cardiff Open 1st Team", date: "07 Oct 2026", ha: "A", score: "19 - 9 (Win)", desc: "19 Goals at Cardiff (2026)" },
    { id: "fx_m1_cardiff_a_2022", team: "Bristol Men's 1st Team", goals: 18, opp: "Cardiff Men's 1", date: "04 Nov 2022", ha: "A", score: "18 - 8 (Win)", desc: "18 Goals at Cardiff (2022)" },
    { id: "fx_o2_aber_2025", team: "Bristol Open 2nd Team", goals: 18, opp: "Aberystwyth Open 1st Team", date: "18 Oct 2025", ha: "H", score: "18 - 8 (Win)", desc: "18 Goals vs Aberystwyth (2025)" },
    { id: "fx_o1_cardiffmet_2025", team: "Bristol Open 1st Team", goals: 17, opp: "Cardiff Met Open 1st Team", date: "08 Oct 2025", ha: "H", score: "17 - 6 (Win)", desc: "17 Goals vs Cardiff Met (2025)" },
    { id: "fx_m1_bath_a_2022", team: "Bristol Men's 1st Team", goals: 16, opp: "Bath Men's 1", date: "05 Nov 2022", ha: "A", score: "16 - 6 (Win)", desc: "16 Goals at Bath (2022)" },
    { id: "fx_m1_imperial_h_2022", team: "Bristol Men's 1st Team", goals: 16, opp: "Imperial Men's 1", date: "23 Nov 2022", ha: "H", score: "16 - 9 (Win)", desc: "16 Goals vs Imperial (2022)" },
    { id: "fx_o1_cardiff_h_2026", team: "Bristol Open 1st Team", goals: 15, opp: "Cardiff Open 1st Team", date: "11 Nov 2026", ha: "H", score: "15 - 12 (Win)", desc: "15 Goals vs Cardiff (2026)" },
    { id: "fx_m2_swansea_2023", team: "Bristol Men's 2nd Team", goals: 15, opp: "Swansea Men's 1", date: "25 Jan 2023", ha: "H", score: "15 - 11 (Win)", desc: "15 Goals vs Swansea (2023)" },
    { id: "fx_o1_oxford_2026", team: "Bristol Open 1st Team", goals: 14, opp: "Oxford Open 1st Team", date: "21 Oct 2026", ha: "H", score: "14 - 8 (Win)", desc: "14 Goals vs Oxford (2026)" },
    { id: "fx_m2_glos_2023", team: "Bristol Men's 2nd Team", goals: 14, opp: "Gloucestershire Men's 1", date: "15 Feb 2023", ha: "H", score: "14 - 10 (Win)", desc: "14 Goals vs Gloucestershire (2023)" },
    { id: "fx_f2_swansea_2026", team: "Bristol Women's 2nd Team", goals: 13, opp: "Swansea Women's 1st Team", date: "07 Feb 2026", ha: "H", score: "13 - 14 (Defeat)", desc: "13 Goals vs Swansea (2026)" },
    { id: "fx_o1_uwe_2025", team: "Bristol Open 1st Team", goals: 11, opp: "UWE Open 1st Team", date: "25 Jan 2025", ha: "H", score: "11 - 11 (Draw)", desc: "11 Goals vs UWE (2025)" },
    { id: "fx_o1_exeter_2026", team: "Bristol Open 1st Team", goals: 10, opp: "Exeter Open 1st Team", date: "14 Oct 2026", ha: "A", score: "10 - 9 (Win)", desc: "10 Goals at Exeter (2026)" },
    { id: "fx_f1_cardiff_2026", team: "Bristol Women's 1st Team", goals: 9, opp: "Cardiff Women's 1st Team", date: "21 Oct 2026", ha: "A", score: "9 - 13 (Defeat)", desc: "9 Goals at Cardiff (2026)" },
    { id: "fx_o1_bath_2026", team: "Bristol Open 1st Team", goals: 8, opp: "Bath Open 1st Team", date: "28 Oct 2026", ha: "A", score: "8 - 6 (Win)", desc: "8 Goals at Bath (2026)" }
  ];

  let candidateFixtures = verifiedFixtures;
  if (isDaily) {
    if (category === 'mens') {
      candidateFixtures = verifiedFixtures.filter(f => (f.team.toLowerCase().includes('open') || f.team.toLowerCase().includes("men's")) && !f.team.toLowerCase().includes("women"));
    } else if (category === 'womens') {
      candidateFixtures = verifiedFixtures.filter(f => f.team.toLowerCase().includes('women') || f.team.toLowerCase().includes('female'));
    }
  }

  // Filter fixtures by active squad
  const eligible = isDaily ? candidateFixtures : verifiedFixtures.filter(f => squadMatchesActive(f.team));
  const pool = eligible.length >= 4 ? eligible : candidateFixtures;
  if (pool.length < 4) return null;

  // Group by squad if possible or select from pool
  const targetSquads = seededShuffle([...new Set(pool.map(f => f.team))], rng);
  for (const sqName of targetSquads) {
    const squadFixtures = pool.filter(f => f.team === sqName);
    const subPool = squadFixtures.length >= 4 ? squadFixtures : pool;
    if (subPool.length < 4) continue;

    const sorted = [...subPool].sort((a, b) => b.goals - a.goals);
    // Find highest scoring fixture
    const topFixture = sorted[0];
    if (sorted[1].goals === topFixture.goals) continue; // Ensure strictly higher

    const distractors = seededShuffle(sorted.slice(1), rng).slice(0, 3);
    if (distractors.length < 3) continue;

    const sig = `fx_high_${topFixture.id}`;
    if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

    const rawOptions = [topFixture, ...distractors].map(f => {
      const oppClean = (f.opp || f.opponent || 'Opponent')
        .replace(/\s*(Women's|Men's|Open|Female)\s*(1st\s+Team|2nd\s+Team|1|2|Team)?/gi, '')
        .trim();
      const ha = (f.ha === 'A' || (f.venue && f.venue.toLowerCase().includes('away')) || (f.desc && f.desc.includes(' at '))) ? 'A' : 'H';
      return {
        title: `vs ${oppClean} on ${f.date} [${ha}]`,
        val: f.goals,
        displayVal: `${f.goals} Goals (${f.score})`
      };
    });
    const options = seededShuffle(rawOptions, rng);

    const correctIdx = options.findIndex(opt => opt.val === topFixture.goals);

    return {
      signature: sig,
      type: 'quad_choice',
      category: 'Matchday Mastermind',
      prompt: `In which historic fixture did Bristol score the most goals?`,
      context: `Official BUCS matchday scorelines`,
      options: options,
      correctIndex: correctIdx,
      explanation: `Bristol scored ${topFixture.goals} goals against ${topFixture.opp} on ${topFixture.date} (Final score: ${topFixture.score}).`
    };
  }
  return null;
} // Idea 4: "Iron Man / Iron Woman" (1v1 Most Total Caps / Appearances)
function generateTotalCapsQuestion(players, rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (!players || players.length < 2) return null;
  const earliest = getEarliestSeasonLabel(gameState.activeSeasons);
  const eligible = players.filter(p => {
    if (p.appearances < 3) return false;
    if (isDaily) {
      if (category === 'mens' && p.gender !== 'Open') return false;
      if (category === 'womens' && p.gender !== 'Female') return false;
    }
    return true;
  });
  if (eligible.length < 2) return null;

  const shuffled = seededShuffle(eligible, rng);
  for (let i = 0; i < shuffled.length - 1; i++) {
    for (let j = i + 1; j < shuffled.length; j++) {
      const p1 = shuffled[i];
      const p2 = shuffled[j];
      if (p1.gender !== p2.gender) continue;
      if (p1.appearances === p2.appearances) continue;

      const diff = Math.abs(p1.appearances - p2.appearances);
      const maxDiff = isDaily ? 6 : (gameState.difficulty === 'hard' ? 3 : (gameState.difficulty === 'medium' ? 6 : 999));
      if (diff > maxDiff) continue;

      const sig = `caps_${[p1.name, p2.name].sort().join('_')}`;
      if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

      const winner = p1.appearances > p2.appearances ? 0 : 1;
      const genderScope = p1.gender === 'Open' ? 'Open Squads' : "Women's Squads";

      return {
        signature: sig,
        type: 'head_to_head',
        category: 'Total Appearances',
        prompt: `Who recorded more total official BUCS match appearances?`,
        context: `${genderScope} • Aggregated data recorded since ${earliest}`,
        options: [
          {
            title: toTitleCase(p1.name),
            subtitle: p1.teams.join(', '),
            val: p1.appearances,
            displayVal: `${p1.appearances} total appearances (${p1.goals} goals)`
          },
          {
            title: toTitleCase(p2.name),
            subtitle: p2.teams.join(', '),
            val: p2.appearances,
            displayVal: `${p2.appearances} total appearances (${p2.goals} goals)`
          }
        ],
        correctIndex: winner,
        explanation: `${winner === 0 ? toTitleCase(p1.name) : toTitleCase(p2.name)} (${winner === 0 ? p1.appearances : p2.appearances} caps) played in more official BUCS fixtures than ${winner === 0 ? toTitleCase(p2.name) : toTitleCase(p1.name)} (${winner === 0 ? p2.appearances : p1.appearances} caps).`
      };
    }
  }
  return null;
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
    // Normal game mode: player must exist in the active players pool (respects squad and gender filters)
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
        context: `Chronological game logs ordered by match date`,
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
        explanation: `${toTitleCase(winnerObj.player)} reached ${target} goals in just ${winnerObj.apps} appearances (scoring their ${target}th goal on ${winnerObj.date} vs ${winnerObj.opponent}), faster than ${toTitleCase(loserObj.player)} who took ${loserObj.apps} appearances (hitting the mark on ${loserObj.date} vs ${loserObj.opponent}).`
      };
    }
  }
  return null;
} // Idea 7: "Season-over-Season Jump" (1v1: Who increased their goal tally by more between consecutive seasons?)
function generateSeasonScoringJumpQuestion(players, rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  const pairs = [
    { s1: '2022/23', s2: '2023/24', label: '22/23 to 23/24' },
    { s1: '2023/24', s2: '2024/25', label: '23/24 to 24/25' },
    { s1: '2024/25', s2: '2025/26', label: '24/25 to 25/26' },
    { s1: '2025/26', s2: '2026/27', label: '25/26 to 26/27' }
  ];

  const shuffledPairs = seededShuffle(pairs, rng);
  for (const pair of shuffledPairs) {
    if (!isDaily) {
      if (!gameState.activeSeasons.includes(pair.s1) || !gameState.activeSeasons.includes(pair.s2)) continue;
    }

    const candidates = [];
    players.forEach(p => {
      if (isDaily) {
        if (category === 'mens' && p.gender !== 'Open') return;
        if (category === 'womens' && p.gender !== 'Female') return;
      }
      const ps = p.perSeason;
      if (ps && ps[pair.s1] && ps[pair.s2]) {
        const g1 = ps[pair.s1].goals;
        const g2 = ps[pair.s2].goals;
        const jump = g2 - g1;
        candidates.push({
          name: p.name,
          gender: p.gender,
          teams: p.teams,
          g1: g1,
          g2: g2,
          jump: jump
        });
      }
    });

    if (candidates.length < 2) continue;
    const shuffled = seededShuffle(candidates, rng);

    for (let i = 0; i < shuffled.length - 1; i++) {
      for (let j = i + 1; j < shuffled.length; j++) {
        const p1 = shuffled[i];
        const p2 = shuffled[j];
        if (p1.gender !== p2.gender) continue;
        if (p1.jump === p2.jump) continue;

        const sig = `jump_${pair.s1}_${pair.s2}_${[p1.name, p2.name].sort().join('_')}`;
        if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

        const winner = p1.jump > p2.jump ? 0 : 1;
        const genderScope = p1.gender === 'Open' ? 'Open Squads' : "Women's Squads";
        const fmtJump = v => (v >= 0 ? `+${v}` : `${v}`);

        return {
          signature: sig,
          type: 'head_to_head',
          category: 'Scoring Leap',
          prompt: `Who increased their goal tally by more from ${pair.label}?`,
          context: `${genderScope} • Year-over-year player progression`,
          options: [
            {
              title: toTitleCase(p1.name),
              subtitle: p1.teams.join(', '),
              val: p1.jump,
              displayVal: `${fmtJump(p1.jump)} goals (${p1.g1} in ${pair.s1} → ${p1.g2} in ${pair.s2})`
            },
            {
              title: toTitleCase(p2.name),
              subtitle: p2.teams.join(', '),
              val: p2.jump,
              displayVal: `${fmtJump(p2.jump)} goals (${p2.g1} in ${pair.s1} → ${p2.g2} in ${pair.s2})`
            }
          ],
          correctIndex: winner,
          explanation: `${winner === 0 ? toTitleCase(p1.name) : toTitleCase(p2.name)} increased their output by ${fmtJump(winner === 0 ? p1.jump : p2.jump)} goals, compared to ${fmtJump(winner === 0 ? p2.jump : p1.jump)} goals for ${winner === 0 ? toTitleCase(p2.name) : toTitleCase(p1.name)}.`
        };
      }
    }
  }
  return null;
}

// --------------------------------------------------------------------------
// NEW QUESTION TYPES (Peak Season 1v1, Single Game Peak 1v1, Match Top Scorer)
// --------------------------------------------------------------------------

// 1. "Who has had a higher peak scoring season, Player A vs Player B"
function generateHigherPeakSeasonQuestion(players, rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (!players || players.length < 2) return null;
  const candidates = [];
  players.forEach(p => {
    if (isDaily) {
      if (category === 'mens' && p.gender !== 'Open') return;
      if (category === 'womens' && p.gender !== 'Female') return;
    }
    if (!p.perSeason || p.appearances < 2 || p.goals < 1) return;
    let peakGoals = -1;
    let peakSeason = '';
    let peakApps = 0;
    Object.entries(p.perSeason).forEach(([sName, sStat]) => {
      if (sStat.goals > peakGoals) {
        peakGoals = sStat.goals;
        peakSeason = sName;
        peakApps = sStat.appearances;
      }
    });
    if (peakGoals >= 1) {
      candidates.push({
        name: p.name,
        gender: p.gender,
        teams: p.teams,
        peakGoals: peakGoals,
        peakSeason: peakSeason,
        peakApps: peakApps
      });
    }
  });

  if (candidates.length < 2) return null;
  const shuffled = seededShuffle(candidates, rng);

  for (let i = 0; i < shuffled.length - 1; i++) {
    for (let j = i + 1; j < shuffled.length; j++) {
      const p1 = shuffled[i];
      const p2 = shuffled[j];
      if (p1.gender !== p2.gender) continue;
      if (p1.peakGoals === p2.peakGoals) continue;

      const diff = Math.abs(p1.peakGoals - p2.peakGoals);
      const maxDiff = isDaily ? 8 : (gameState.difficulty === 'hard' ? 5 : (gameState.difficulty === 'medium' ? 12 : 999));
      if (diff > maxDiff) continue;

      const sig = `peak_season_${[p1.name, p2.name].sort().join('_')}`;
      if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

      const winner = p1.peakGoals > p2.peakGoals ? 0 : 1;
      const genderScope = p1.gender === 'Open' ? 'Open Squads' : "Women's Squads";
      const winP = winner === 0 ? p1 : p2;
      const loseP = winner === 0 ? p2 : p1;

      return {
        signature: sig,
        type: 'head_to_head',
        category: 'Career Peak Season',
        prompt: `Who recorded a higher single-season peak goal tally in BUCS?`,
        context: `${genderScope} • Career single-campaign peak`,
        options: [
          {
            title: toTitleCase(p1.name),
            subtitle: p1.teams.join(', '),
            val: p1.peakGoals,
            displayVal: `${p1.peakGoals} goals (${p1.peakSeason})`
          },
          {
            title: toTitleCase(p2.name),
            subtitle: p2.teams.join(', '),
            val: p2.peakGoals,
            displayVal: `${p2.peakGoals} goals (${p2.peakSeason})`
          }
        ],
        correctIndex: winner,
        explanation: `${toTitleCase(winP.name)} recorded a peak of ${winP.peakGoals} goals in ${winP.peakSeason}, higher than ${toTitleCase(loseP.name)}'s peak of ${loseP.peakGoals} goals in ${loseP.peakSeason}.`
      };
    }
  }
  return null;
}

// 2. "Who has recorded more goals in a single BUCS game, Player A or Player B"
function generateSingleGamePeakQuestion(rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (typeof MATCH_STATS === 'undefined' || !MATCH_STATS.peaks) return null;
  const peaksMap = MATCH_STATS.peaks;
  let peakList = Object.values(peaksMap).filter(p => p.goals >= 2);
  if (isDaily) {
    if (category === 'mens') {
      peakList = peakList.filter(p => (p.bristolTeam.toLowerCase().includes('open') || p.bristolTeam.toLowerCase().includes("men's")) && !p.bristolTeam.toLowerCase().includes("women"));
    } else if (category === 'womens') {
      peakList = peakList.filter(p => p.bristolTeam.toLowerCase().includes('women') || p.bristolTeam.toLowerCase().includes('female'));
    }
  }
  if (peakList.length < 2) return null;

  const shuffled = seededShuffle(peakList, rng);

  for (let i = 0; i < shuffled.length - 1; i++) {
    for (let j = i + 1; j < shuffled.length; j++) {
      const p1 = shuffled[i];
      const p2 = shuffled[j];
      if (p1.name.toLowerCase() === p2.name.toLowerCase()) continue;
      if (p1.goals === p2.goals) continue;

      const diff = Math.abs(p1.goals - p2.goals);
      const maxDiff = isDaily ? 4 : (gameState.difficulty === 'hard' ? 2 : (gameState.difficulty === 'medium' ? 5 : 999));
      if (diff > maxDiff) continue;

      const sig = `single_game_${[p1.name, p2.name].sort().join('_')}`;
      if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

      const winner = p1.goals > p2.goals ? 0 : 1;
      const winP = winner === 0 ? p1 : p2;
      const loseP = winner === 0 ? p2 : p1;

      return {
        signature: sig,
        type: 'head_to_head',
        category: 'Single-Match Goal Peak',
        prompt: `Who has scored more goals for Bristol in a single BUCS match?`,
        context: `Official BUCS matchday team sheet performances for Bristol`,
        options: [
          {
            title: toTitleCase(p1.name),
            subtitle: p1.bristolTeam,
            val: p1.goals,
            displayVal: `${p1.goals} goals (${p1.venue}, ${p1.date})`
          },
          {
            title: toTitleCase(p2.name),
            subtitle: p2.bristolTeam,
            val: p2.goals,
            displayVal: `${p2.goals} goals (${p2.venue}, ${p2.date})`
          }
        ],
        correctIndex: winner,
        explanation: `${toTitleCase(winP.name)} scored ${winP.goals} goals for Bristol ${winP.venue} (${winP.date}), higher than ${toTitleCase(loseP.name)}'s single-game peak of ${loseP.goals} goals.`
      };
    }
  }
  return null;
}

// 3. "Guess the bristol top scorer from a game from options (options all played, prioritise scorers)"
function generateGameTopScorerQuestion(rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (typeof MATCH_STATS === 'undefined' || !MATCH_STATS.matches || MATCH_STATS.matches.length === 0) return null;
  let candidateMatches = MATCH_STATS.matches;
  if (isDaily) {
    if (category === 'mens') {
      candidateMatches = candidateMatches.filter(m => (m.bristolTeam.toLowerCase().includes('open') || m.bristolTeam.toLowerCase().includes("men's")) && !m.bristolTeam.toLowerCase().includes("women"));
    } else if (category === 'womens') {
      candidateMatches = candidateMatches.filter(m => m.bristolTeam.toLowerCase().includes('women') || m.bristolTeam.toLowerCase().includes('female'));
    }
  }
  const matches = seededShuffle(candidateMatches, rng);

  for (const m of matches) {
    if (!m.roster || m.roster.length < 4) continue;
    if (!m.topScorer || m.topScorer.goals <= 0) continue;
    if (m.runnerUp && m.runnerUp.goals === m.topScorer.goals) continue;

    // Check squad and season match when not in Daily mode
    if (!isDaily && gameState.gameMode !== 'daily') {
      if (m.bristolTeam && !squadMatchesActive(m.bristolTeam)) continue;
      const seasonMap = { '21-22': '2021/22', '22-23': '2022/23', '23-24': '2023/24', '24-25': '2024/25', '25-26': '2025/26', '26-27': '2026/27' };
      const fullSeason = seasonMap[m.season] || m.season;
      if (gameState.activeSeasons && gameState.activeSeasons.length > 0 && !gameState.activeSeasons.includes(fullSeason)) continue;
    }

    const topScorer = m.topScorer;
    const sig = `game_top_${m.date}_${(m.opponent || '').replace(/\s+/g, '_')}`;
    if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) continue;

    // Filter roster for distractors: must have played for Bristol in this game, prioritize goalscorers!
    const otherPlayers = m.roster.filter(p => p.name.toLowerCase() !== topScorer.name.toLowerCase());
    if (otherPlayers.length < 3) continue;

    // Prioritize scorers first, then non-scorers
    const otherScorers = seededShuffle(otherPlayers.filter(p => p.goals > 0), rng);
    const nonScorers = seededShuffle(otherPlayers.filter(p => p.goals === 0), rng);
    const candidateDistractors = [...otherScorers, ...nonScorers];
    const pickedDistractors = candidateDistractors.slice(0, 3);
    if (pickedDistractors.length < 3) continue;

    const rawOptions = [topScorer, ...pickedDistractors].map(p => ({
      title: toTitleCase(p.name),
      val: p.goals,
      displayVal: `${p.goals} goal${p.goals === 1 ? '' : 's'}`
    }));
    const allOptions = seededShuffle(rawOptions, rng);

    const correctIdx = allOptions.findIndex(opt => opt.title.toLowerCase() === topScorer.name.toLowerCase());
    const matchDate = m.formattedDate || formatFixtureDate(m.date);

    return {
      signature: sig,
      type: 'quad_choice',
      category: 'Matchday Top Scorer',
      prompt: `Who scored the most goals for Bristol ${m.venue} on ${matchDate}?`,
      context: `${m.bristolTeam} • All options played for Bristol in this match`,
      options: allOptions,
      correctIndex: correctIdx,
      explanation: `${toTitleCase(topScorer.name)} scored a team-leading ${topScorer.goals} goals for Bristol ${m.venue} on ${matchDate}.`
    };
  }
  return null;
}


// 2. Dynamic Combined Group Goals: Tuned by Difficulty (1-5 Goals on Hard)
function generateGroupCombinedQuestion(players) {
  const openScorers = players.filter(p => p.gender === 'Open' && p.goals > 0);
  const femaleScorers = players.filter(p => p.gender === 'Female' && p.goals > 0);

  let pool = [];
  if (openScorers.length >= 6 && femaleScorers.length >= 6) {
    pool = Math.random() < 0.5 ? openScorers : femaleScorers;
  } else if (openScorers.length >= 6) {
    pool = openScorers;
  } else if (femaleScorers.length >= 6) {
    pool = femaleScorers;
  } else {
    return null;
  }

  const scorers = pool;
  const genderScope = scorers[0].gender === 'Open' ? 'Open Squads' : "Women's Squads";
  const earliest = getEarliestSeasonLabel(gameState.activeSeasons);
  const maxDiffAllowed = getDiffTolerance('group_goals');

  for (let attempt = 0; attempt < 200; attempt++) {
    const shuffled = [...scorers].sort(() => 0.5 - Math.random());
    const sizeA = (attempt % 2 === 0) ? 2 : 3;
    const sizeB = (attempt % 3 === 0) ? 2 : 3;

    const groupA = shuffled.slice(0, sizeA);
    const groupB = shuffled.slice(sizeA, sizeA + sizeB);

    const totalA = groupA.reduce((sum, p) => sum + p.goals, 0);
    const totalB = groupB.reduce((sum, p) => sum + p.goals, 0);

    if (totalA === totalB) continue;

    const diff = Math.abs(totalA - totalB);
    if (diff <= maxDiffAllowed) {
      const namesA = groupA.map(p => p.name).sort().join('_');
      const namesB = groupB.map(p => p.name).sort().join('_');
      const sig = `grp_${[namesA, namesB].sort().join('__')}`;

      if (gameState.recentQuestionSignatures.includes(sig)) continue;

      return {
        signature: sig,
        type: 'group_combined',
        category: 'Combined Squad Goals',
        prompt: `Which player group recorded more combined goals?`,
        context: `${genderScope} • Combined statistics recorded since the ${earliest} season`,
        groupA: {
          name: "Group 1",
          members: groupA.map(p => ({ name: p.name, goals: p.goals })),
          total: totalA
        },
        groupB: {
          name: "Group 2",
          members: groupB.map(p => ({ name: p.name, goals: p.goals })),
          total: totalB
        },
        correctIndex: totalA > totalB ? 0 : 1,
        explanation: `${totalA > totalB ? 'Group 1' : 'Group 2'} (${Math.max(totalA, totalB)} goals) exceeded ${totalA > totalB ? 'Group 2' : 'Group 1'} (${Math.min(totalA, totalB)} goals) by ${diff} goal${diff > 1 ? 's' : ''}.`
      };
    }
  }
  return null;
}











// 3. Dynamic Drag & Rank: Order 3–4 Players (Guaranteed No Ties, Single Gender Category)
function generateOrderingQuestion(players, rng, isDaily = false, category = 'mixed') {
  if (!rng) rng = Math.random;
  if (!players || players.length < 3) return null;

  const count = isDaily ? 4 : ((gameState.difficulty === 'hard' || gameState.currentStreak >= 5) ? 4 : 3);
  const earliest = getEarliestSeasonLabel(gameState.activeSeasons);

  const stats = [
    { key: 'goals', label: 'total goals scored', prompt: 'Rank these players from highest to lowest total goals scored', formatter: v => `${v} goals` },
    { key: 'appearances', label: 'match appearances', prompt: 'Rank these players from most to fewest match appearances', formatter: v => `${v} appearances` },
    { key: 'wins', label: 'matches won', prompt: 'Rank these players from most to fewest matches won', formatter: v => `${v} wins` }
  ];
  const chosenStat = stats[Math.floor(rng() * stats.length)];

  // Group candidate players by gender to prevent cross-gender mixing
  const openCandidates = players.filter(p => p.gender === 'Open');
  const femaleCandidates = players.filter(p => p.gender === 'Female');

  let targetPool = [];
  if (isDaily && category === 'mens') {
    targetPool = openCandidates;
  } else if (isDaily && category === 'womens') {
    targetPool = femaleCandidates;
  } else if (openCandidates.length >= count && femaleCandidates.length >= count) {
    targetPool = rng() < 0.5 ? openCandidates : femaleCandidates;
  } else if (openCandidates.length >= count) {
    targetPool = openCandidates;
  } else if (femaleCandidates.length >= count) {
    targetPool = femaleCandidates;
  } else {
    return null;
  }

  const genderLabel = targetPool[0].gender === 'Open' ? 'Open Squad Players' : "Women's Squad Players";
  const candidatePool = seededShuffle(targetPool, rng);
  const selected = [];
  const usedValues = new Set();

  for (const p of candidatePool) {
    const val = p[chosenStat.key];
    if (val > 0 && !usedValues.has(val)) {
      usedValues.add(val);
      selected.push({
        id: p.name.replace(/\s+/g, '_'),
        name: toTitleCase(p.name),
        teams: p.teams.join(', '),
        val: val,
        displayVal: chosenStat.formatter(val)
      });
      if (selected.length === count) break;
    }
  }

  if (selected.length < count) return null;

  const sortedDesc = [...selected].sort((a, b) => b.val - a.val);
  const sig = `order_${sortedDesc.map(x => x.id).join('_')}_${chosenStat.key}`;
  if (!isDaily && gameState.recentQuestionSignatures.includes(sig)) return null;

  let scrambled = [...selected];
  let tries = 0;
  while (JSON.stringify(scrambled.map(x => x.id)) === JSON.stringify(sortedDesc.map(x => x.id)) && tries < 10) {
    scrambled = seededShuffle(scrambled, rng);
    tries++;
  }
  if (JSON.stringify(scrambled.map(x => x.id)) === JSON.stringify(sortedDesc.map(x => x.id))) {
    // Manually swap first two if still in sorted order
    [scrambled[0], scrambled[1]] = [scrambled[1], scrambled[0]];
  }

  return {
    signature: sig,
    type: 'ordering',
    category: 'Rank Ordering',
    prompt: chosenStat.prompt,
    context: `Drag cards into order (Highest at top, lowest at bottom) • ${genderLabel} • Since ${earliest}`,
    items: scrambled,
    correctOrderIds: sortedDesc.map(x => x.id),
    sortedItems: sortedDesc,
    explanation: `Official order: ` + sortedDesc.map((x, i) => `${i + 1}. ${x.name} (${x.displayVal})`).join(', ')
  };
}

// 4. Dynamic Single-Season Peak: Directly compares a player's real seasons in data
function generateSeasonPeakQuestion(players) {
  const multiSeasonPlayers = players.filter(p => Object.keys(p.perSeason).length >= 2);
  if (multiSeasonPlayers.length === 0) return null;

  const shuffled = [...multiSeasonPlayers].sort(() => 0.5 - Math.random());
  for (const p of shuffled) {
    const sKeys = Object.keys(p.perSeason);
    const s1 = sKeys[0];
    const s2 = sKeys[1];
    const g1 = p.perSeason[s1].goals;
    const g2 = p.perSeason[s2].goals;

    if (g1 !== g2) {
      const sig = `peak_${p.name.replace(/\s+/g, '_')}_${s1}_${s2}`;
      if (gameState.recentQuestionSignatures.includes(sig)) continue;

      const teamSquad1 = (p.perSeason[s1].teams && p.perSeason[s1].teams[0]) ? p.perSeason[s1].teams[0] : (p.teams[0] || "Bristol");
      const teamSquad2 = (p.perSeason[s2].teams && p.perSeason[s2].teams[0]) ? p.perSeason[s2].teams[0] : (p.teams[0] || "Bristol");
      const teamGames1 = getTeamGamesInSeason(s1, teamSquad1);
      const teamGames2 = getTeamGamesInSeason(s2, teamSquad2);

      return {
        signature: sig,
        type: 'season_peak',
        category: 'Single-Season Peak',
        prompt: `In which single season campaign did ${p.name} record more total goals?`,
        context: `Individual Campaign Comparison • Team Games Included`,
        options: [
          { title: `${s1} Season`, subtitle: `${p.name}`, val: g1, displayVal: `${g1} goals in ${p.perSeason[s1].appearances} caps (${teamGames1} team matches played)` },
          { title: `${s2} Season`, subtitle: `${p.name}`, val: g2, displayVal: `${g2} goals in ${p.perSeason[s2].appearances} caps (${teamGames2} team matches played)` }
        ],
        correctIndex: g1 > g2 ? 0 : 1,
        explanation: `${p.name} scored ${Math.max(g1, g2)} goals in ${g1 > g2 ? s1 : s2} (${g1 > g2 ? teamGames1 : teamGames2} team matches played), compared to ${Math.min(g1, g2)} in ${g1 > g2 ? s2 : s1} (${g1 > g2 ? teamGames2 : teamGames1} team matches played).`
      };
    }
  }
  return null;
}











// 5. Official Match Outcome Trivia (100% Scraped & Verified BUCS Match Sheets)
function generateMatchTriviaQuestion() {
  const verifiedMatches = [
    { id: "m_o1_cardiff_2026", team: "Bristol Open 1st Team", date: "07 Oct 2026", opp: "Cardiff Open 1st Team", venue: "Away", score: "19 - 9", result: "Win" },
    { id: "m_o1_exeter_2026", team: "Bristol Open 1st Team", date: "14 Oct 2026", opp: "Exeter Open 1st Team", venue: "Away", score: "10 - 9", result: "Win" },
    { id: "m_o1_bath_2026", team: "Bristol Open 1st Team", date: "28 Oct 2026", opp: "Bath Open 1st Team", venue: "Away", score: "8 - 6", result: "Win" },
    { id: "m_o1_exeter_draw_2026", team: "Bristol Open 1st Team", date: "18 Nov 2026", opp: "Exeter Open 1st Team", venue: "Home", score: "10 - 10", result: "Draw" },
    { id: "m_o1_cardiff_h_2026", team: "Bristol Open 1st Team", date: "11 Nov 2026", opp: "Cardiff Open 1st Team", venue: "Home", score: "15 - 12", result: "Win" },
    { id: "m_o1_oxford_2026", team: "Bristol Open 1st Team", date: "21 Oct 2026", opp: "Oxford Open 1st Team", venue: "Home", score: "14 - 8", result: "Win" },
    { id: "m_o1_cardiffmet_2025", team: "Bristol Open 1st Team", date: "08 Oct 2025", opp: "Cardiff Met Open 1st Team", venue: "Home", score: "17 - 6", result: "Win" },
    { id: "m_o1_bath_away_2025", team: "Bristol Open 1st Team", date: "22 Oct 2025", opp: "Bath Open 1st Team", venue: "Away", score: "6 - 8", result: "Loss" },
    { id: "m_o1_uwe_draw_2025", team: "Bristol Open 1st Team", date: "25 Jan 2025", opp: "UWE Open 1st Team", venue: "Home", score: "11 - 11", result: "Draw" },
    { id: "m_o2_plymouth_2026", team: "Bristol Open 2nd Team", date: "21 Oct 2026", opp: "Plymouth Open 1st Team", venue: "Away", score: "9 - 16", result: "Loss" },
    { id: "m_o2_bath_2026", team: "Bristol Open 2nd Team", date: "24 Oct 2026", opp: "Bath Open 2nd Team", venue: "Home", score: "8 - 16", result: "Loss" },
    { id: "m_o2_aber_2025", team: "Bristol Open 2nd Team", date: "18 Oct 2025", opp: "Aberystwyth Open 1st Team", venue: "Home", score: "18 - 8", result: "Win" },
    { id: "m_o2_aber_away_2026", team: "Bristol Open 2nd Team", date: "04 Feb 2026", opp: "Aberystwyth Open 1st Team", venue: "Away", score: "4 - 13", result: "Loss" },
    { id: "m_o2_cardiff_2026", team: "Bristol Open 2nd Team", date: "28 Jan 2026", opp: "Cardiff Open 1st Team", venue: "Home", score: "5 - 20", result: "Loss" },
    { id: "m_f1_bath_2026", team: "Bristol Women's 1st Team", date: "14 Oct 2026", opp: "Bath Women's 1st Team", venue: "Home", score: "6 - 13", result: "Loss" },
    { id: "m_f1_cardiff_2026", team: "Bristol Women's 1st Team", date: "21 Oct 2026", opp: "Cardiff Women's 1st Team", venue: "Away", score: "9 - 13", result: "Loss" },
    { id: "m_f1_oxford_2026", team: "Bristol Women's 1st Team", date: "07 Nov 2026", opp: "Oxford Women's 1st Team", venue: "Home", score: "3 - 10", result: "Loss" },
    { id: "m_f1_exeter_2025", team: "Bristol Women's 1st Team", date: "22 Oct 2025", opp: "Exeter Women's 1st Team", venue: "Home", score: "22 - 7", result: "Win" },
    { id: "m_w1_cardiff_2023", team: "Bristol Women's 1st Team", date: "22 Nov 2023", opp: "Cardiff Women's 1st Team", venue: "Home", score: "29 - 12", result: "Win" },
    { id: "m_f2_camb_2026", team: "Bristol Women's 2nd Team", date: "21 Nov 2026", opp: "Cambridge Women's 1st Team", venue: "Home", score: "5 - 17", result: "Loss" },
    { id: "m_f2_southampton_2026", team: "Bristol Women's 2nd Team", date: "14 Oct 2026", opp: "Southampton Women's 1st Team", venue: "Away", score: "5 - 30", result: "Loss" },
    { id: "m_f2_swansea_2026", team: "Bristol Women's 2nd Team", date: "07 Feb 2026", opp: "Swansea Women's 1st Team", venue: "Home", score: "13 - 14", result: "Loss" }
  ];

  const available = verifiedMatches.filter(m => {
    if (gameState.recentQuestionSignatures.includes(m.id)) return false;
    return squadMatchesActive(m.team);
  });
  if (available.length === 0) return null;
  const m = available[Math.floor(Math.random() * available.length)];

  return {
    signature: m.id,
    type: 'match_trivia',
    category: 'Historic Fixture Outcome',
    prompt: `Did the ${m.team} win against ${m.opp}?`,
    context: `${m.date} • ${m.venue} Fixture`,
    options: [
      { title: "Bristol Won", subtitle: `${m.team} Victory`, val: 'Win', displayVal: `Official Score: ${m.score} (${m.result})` },
      { title: "Defeat or Draw", subtitle: "Did Not Win", val: 'Loss', displayVal: `Official Score: ${m.score} (${m.result})` }
    ],
    correctIndex: m.result === 'Win' ? 0 : 1,
    explanation: `The match concluded ${m.score} (${m.team} ${m.result}).`
  };
}

// 6. Specific Match Goal Differential: Which game had a superior positive goal difference? (100% Real Scraped Fixtures)
function generateTeamGoalDifferentialQuestion() {
  const verifiedDiffs = [
    {
      id: "diff_o1_cardiffmet_vs_cardiff",
      team: "Bristol Open 1st Team",
      prompt: "In which fixture did the Bristol Open 1st Team record a higher positive goal difference?",
      optA: { title: "vs Cardiff Met (08 Oct 2025)", diff: 11, display: "+11 Differential (17 - 6 Win)" },
      optB: { title: "vs Cardiff (07 Oct 2026)", diff: 10, display: "+10 Differential (19 - 9 Win)" }
    },
    {
      id: "diff_o1_oxford_vs_bath",
      team: "Bristol Open 1st Team",
      prompt: "In which fixture did the Bristol Open 1st Team record a higher positive goal difference?",
      optA: { title: "vs Oxford (21 Oct 2026)", diff: 6, display: "+6 Differential (14 - 8 Win)" },
      optB: { title: "vs Bath (28 Oct 2026)", diff: 2, display: "+2 Differential (8 - 6 Win)" }
    },
    {
      id: "diff_o1_cardiff_vs_exeter",
      team: "Bristol Open 1st Team",
      prompt: "In which fixture did the Bristol Open 1st Team record a higher positive goal difference?",
      optA: { title: "vs Cardiff (11 Nov 2026)", diff: 3, display: "+3 Differential (15 - 12 Win)" },
      optB: { title: "vs Exeter (18 Nov 2026)", diff: 0, display: "0 Differential (10 - 10 Draw)" }
    },
    {
      id: "diff_o2_aber_vs_plymouth",
      team: "Bristol Open 2nd Team",
      prompt: "In which fixture did the Bristol Open 2nd Team record a higher positive goal difference?",
      optA: { title: "vs Aberystwyth (18 Oct 2025)", diff: 10, display: "+10 Differential (18 - 8 Win)" },
      optB: { title: "vs Plymouth (21 Oct 2026)", diff: -7, display: "-7 Differential (9 - 16 Defeat)" }
    },
    {
      id: "diff_o2_bath_vs_cardiff",
      team: "Bristol Open 2nd Team",
      prompt: "In which fixture did the Bristol Open 2nd Team record a higher positive goal difference?",
      optA: { title: "vs Bath Open 2 (24 Oct 2026)", diff: -8, display: "-8 Differential (8 - 16 Defeat)" },
      optB: { title: "vs Cardiff Open 1 (28 Jan 2026)", diff: -15, display: "-15 Differential (5 - 20 Defeat)" }
    },
    {
      id: "diff_o2_aberaway_vs_cardiffaway",
      team: "Bristol Open 2nd Team",
      prompt: "In which fixture did the Bristol Open 2nd Team record a higher positive goal difference?",
      optA: { title: "at Aberystwyth (04 Feb 2026)", diff: -9, display: "-9 Differential (4 - 13 Defeat)" },
      optB: { title: "at Cardiff Open 1 (04 Dec 2024)", diff: -16, display: "-16 Differential (9 - 25 Defeat)" }
    },
    {
      id: "diff_f1_exeter_vs_bath",
      team: "Bristol Women's 1st Team",
      prompt: "In which fixture did the Bristol Women's 1st Team record a higher positive goal difference?",
      optA: { title: "vs Exeter (22 Oct 2025)", diff: 15, display: "+15 Differential (22 - 7 Win)" },
      optB: { title: "vs Bath (14 Oct 2026)", diff: -7, display: "-7 Differential (6 - 13 Defeat)" }
    },
    {
      id: "diff_f1_cardiff_vs_bath26",
      team: "Bristol Women's 1st Team",
      prompt: "In which fixture did the Bristol Women's 1st Team record a higher positive goal difference?",
      optA: { title: "vs Cardiff (22 Nov 2023)", diff: 17, display: "+17 Differential (29 - 12 Win)" },
      optB: { title: "at Bath (18 Nov 2026)", diff: -17, display: "-17 Differential (9 - 26 Defeat)" }
    },
    {
      id: "diff_f1_cardiff26_vs_oxford26",
      team: "Bristol Women's 1st Team",
      prompt: "In which fixture did the Bristol Women's 1st Team record a higher positive goal difference?",
      optA: { title: "at Cardiff (21 Oct 2026)", diff: -4, display: "-4 Differential (9 - 13 Defeat)" },
      optB: { title: "vs Oxford (07 Nov 2026)", diff: -7, display: "-7 Differential (3 - 10 Defeat)" }
    },
    {
      id: "diff_f2_swansea_vs_cambridge",
      team: "Bristol Women's 2nd Team",
      prompt: "In which fixture did the Bristol Women's 2nd Team record a higher positive goal difference?",
      optA: { title: "vs Swansea (07 Feb 2026)", diff: -1, display: "-1 Differential (13 - 14 Defeat)" },
      optB: { title: "vs Cambridge (21 Nov 2026)", diff: -12, display: "-12 Differential (5 - 17 Defeat)" }
    },
    {
      id: "diff_f2_cambridge_vs_southampton",
      team: "Bristol Women's 2nd Team",
      prompt: "In which fixture did the Bristol Women's 2nd Team record a higher positive goal difference?",
      optA: { title: "vs Cambridge (21 Nov 2026)", diff: -12, display: "-12 Differential (5 - 17 Defeat)" },
      optB: { title: "at Southampton (14 Oct 2026)", diff: -25, display: "-25 Differential (5 - 30 Defeat)" }
    },
    {
      id: "diff_f2_southampton_vs_cardiffmet",
      team: "Bristol Women's 2nd Team",
      prompt: "In which fixture did the Bristol Women's 2nd Team record a higher positive goal difference?",
      optA: { title: "at Southampton (14 Oct 2026)", diff: -25, display: "-25 Differential (5 - 30 Defeat)" },
      optB: { title: "at Cardiff Met (18 Nov 2026)", diff: -51, display: "-51 Differential (9 - 60 Defeat)" }
    }
  ];

  const available = verifiedDiffs.filter(d => {
    if (gameState.recentQuestionSignatures.includes(d.id)) return false;
    return squadMatchesActive(d.team);
  });
  if (available.length === 0) return null;
  const d = available[Math.floor(Math.random() * available.length)];
  const correct = d.optA.diff > d.optB.diff ? 0 : 1;

  return {
    signature: d.id,
    type: 'team_goal_differential',
    category: 'Match Goal Differential',
    prompt: d.prompt,
    context: `${d.team} • Official BUCS Fixture Comparison`,
    options: [
      { title: d.optA.title, subtitle: d.team, val: d.optA.diff, displayVal: d.optA.display },
      { title: d.optB.title, subtitle: d.team, val: d.optB.diff, displayVal: d.optB.display }
    ],
    correctIndex: correct,
    explanation: `${correct === 0 ? d.optA.title : d.optB.title} (${correct === 0 ? d.optA.display : d.optB.display}) was superior to ${correct === 0 ? d.optB.title : d.optA.title} (${correct === 0 ? d.optB.display : d.optA.display}).`
  };
}

// 7. Team Records vs Opponent (100% Verified Head-to-Head Records)
function generateTeamRecordQuestion() {
  const earliest = getEarliestSeasonLabel(gameState.activeSeasons);

  const verifiedScenarios = [
    {
      id: "tr_open1_cardiff_exeter",
      team: "Bristol Open 1st Team",
      prompt: "Against which opponent did the Bristol Open 1st Team achieve a higher win percentage in 2026/27?",
      optA: { name: "Cardiff Open 1st Team", winRate: 100.0, display: "100.0% Win Rate (2W - 0D - 0L: 19-9, 15-12)" },
      optB: { name: "Exeter Open 1st Team", winRate: 75.0, display: "75.0% Win Rate (1W - 1D - 0L: 10-9, 10-10)" }
    },
    {
      id: "tr_open2_aber_plymouth",
      team: "Bristol Open 2nd Team",
      prompt: "Against which opponent does the Bristol Open 2nd Team hold more total victories across 2025/26 and 2026/27?",
      optA: { name: "Aberystwyth Open 1st Team", winRate: 50.0, display: "1 Victory (50.0% Win Rate, 1W - 0D - 1L)" },
      optB: { name: "Plymouth Open 1st Team", winRate: 0.0, display: "0 Victories (0.0% Win Rate, 0W - 0D - 1L)" }
    },
    {
      id: "tr_fem1_exeter_bath",
      team: "Bristol Women's 1st Team",
      prompt: "Against which opponent did the Bristol Women's 1st Team record a higher competitive win rate?",
      optA: { name: "Exeter Women's 1st Team", winRate: 100.0, display: "100.0% Win Rate (1W - 0D - 0L: 22-7 Win)" },
      optB: { name: "Bath Women's 1st Team", winRate: 0.0, display: "0.0% Win Rate (0W - 0D - 2L: 6-13, 9-26)" }
    },
    {
      id: "tr_open2_aber_cardiff",
      team: "Bristol Open 2nd Team",
      prompt: "Against which opponent does the Bristol Open 2nd Team hold a higher win percentage?",
      optA: { name: "Aberystwyth Open 1st Team", winRate: 50.0, display: "50.0% Win Rate (1W - 0D - 1L)" },
      optB: { name: "Cardiff Open 1st Team", winRate: 0.0, display: "0.0% Win Rate (0W - 0D - 2L: 5-20, 9-25)" }
    }
  ];

  const available = verifiedScenarios.filter(s => {
    if (gameState.recentQuestionSignatures.includes(s.id)) return false;
    return squadMatchesActive(s.team);
  });
  if (available.length === 0) return null;
  const s = available[Math.floor(Math.random() * available.length)];
  const correct = s.optA.winRate > s.optB.winRate ? 0 : 1;

  return {
    signature: s.id,
    type: 'team_opponent',
    category: 'Squad Record by Opponent',
    prompt: s.prompt,
    context: `${s.team} • Competitive fixtures recorded since the ${earliest} season`,
    options: [
      { title: s.optA.name, subtitle: s.team, val: s.optA.winRate, displayVal: s.optA.display },
      { title: s.optB.name, subtitle: s.team, val: s.optB.winRate, displayVal: s.optB.display }
    ],
    correctIndex: correct,
    explanation: `${correct === 0 ? s.optA.name : s.optB.name} (${correct === 0 ? s.optA.display : s.optB.display}) was superior to ${correct === 0 ? s.optB.name : s.optA.name} (${correct === 0 ? s.optB.display : s.optA.display}).`
  };
}

// 8. Dynamic Squad Season Campaign Win Rate: Compares a Bristol squad across seasons in data
function generateSquadSeasonWinRateQuestion(teams) {
  if (teams.length < 2) return null;

  const qualified = teams.filter(t => (t.record.wins + t.record.losses + t.record.draws) >= 4);
  if (qualified.length < 2) return null;

  const shuffled = [...qualified].sort(() => 0.5 - Math.random());
  for (let i = 0; i < shuffled.length - 1; i++) {
    for (let j = i + 1; j < shuffled.length; j++) {
      const t1 = shuffled[i];
      const t2 = shuffled[j];

      // Strict gender consistency: Never compare an Open squad against a Women's squad
      if (getSquadGender(t1.name) !== getSquadGender(t2.name)) continue;

      const total1 = t1.record.wins + t1.record.draws + t1.record.losses;
      const total2 = t2.record.wins + t2.record.draws + t2.record.losses;
      const rate1 = parseFloat(((t1.record.wins / total1) * 100).toFixed(1));
      const rate2 = parseFloat(((t2.record.wins / total2) * 100).toFixed(1));

      if (rate1 !== rate2) {
        const sig = `sq_wr_${t1.season}_${t1.standardSquad}_${t2.season}_${t2.standardSquad}`;
        if (gameState.recentQuestionSignatures.includes(sig)) continue;

        const correct = rate1 > rate2 ? 0 : 1;
        return {
          signature: sig,
          type: 'squad_season_winrate',
          category: 'Campaign Win Rate',
          prompt: `Which campaign achieved a higher regular season match win percentage?`,
          context: `Official BUCS Final Standings`,
          options: [
            {
              title: `${t1.season} ${t1.name}`,
              subtitle: `${t1.standardSquad} Campaign`,
              val: rate1,
              displayVal: `${rate1}% Win Rate (${total1} team games played: ${t1.record.wins}W - ${t1.record.draws}D - ${t1.record.losses}L)`
            },
            {
              title: `${t2.season} ${t2.name}`,
              subtitle: `${t2.standardSquad} Campaign`,
              val: rate2,
              displayVal: `${rate2}% Win Rate (${total2} team games played: ${t2.record.wins}W - ${t2.record.draws}D - ${t2.record.losses}L)`
            }
          ],
          correctIndex: correct,
          explanation: `${correct === 0 ? t1.season + ' ' + t1.name : t2.season + ' ' + t2.name} (${correct === 0 ? rate1 : rate2}%, ${correct === 0 ? total1 : total2} games played) achieved a higher win rate than ${correct === 0 ? t2.season + ' ' + t2.name : t1.season + ' ' + t1.name} (${correct === 0 ? rate2 : rate1}%, ${correct === 0 ? total2 : total1} games played).`
        };
      }
    }
  }
  return null;
}











// 9. Player "Blind Stat Sheet" Guessing (100% Sourced From Real Player Records)
function generateStatSheetGuessQuestion(players) {
  if (players.length < 4) return null;

  const candidates = players.filter(p => p.appearances >= 3 && p.goals >= 2);
  if (candidates.length < 4) return null;

  const available = candidates.filter(p => !gameState.recentQuestionSignatures.includes(`ssg_${p.name}`));
  const pool = available.length >= 4 ? available : candidates;

  const target = pool[Math.floor(Math.random() * pool.length)];

  // Allow for mixed gender options pools if both genders are selected
  const hasOpen = gameState.activeTeams.some(t => t.startsWith('Open'));
  const hasFemale = gameState.activeTeams.some(t => t.startsWith('Female'));
  const allowMixedGender = hasOpen && hasFemale;

  let distractors = [];
  if (allowMixedGender) {
    const oppGender = target.gender === 'Open' ? 'Female' : 'Open';
    const oppCandidates = candidates.filter(p => p.name !== target.name && p.gender === oppGender).sort(() => 0.5 - Math.random());
    const sameCandidates = candidates.filter(p => p.name !== target.name && p.gender === target.gender).sort(() => 0.5 - Math.random());

    if (oppCandidates.length > 0 && sameCandidates.length > 0) {
      // Pick 1 or 2 opposite gender players, and the rest from same gender
      const numOpp = Math.min(oppCandidates.length, Math.random() < 0.5 ? 1 : 2);
      const chosenOpp = oppCandidates.slice(0, numOpp);
      const remainingNeeded = 3 - chosenOpp.length;
      const chosenSame = sameCandidates.slice(0, remainingNeeded);
      distractors = [...chosenOpp, ...chosenSame];
      if (distractors.length < 3) {
        const extraOpp = oppCandidates.slice(numOpp, numOpp + (3 - distractors.length));
        distractors = [...distractors, ...extraOpp];
      }
    } else {
      const combined = [...oppCandidates, ...sameCandidates].sort(() => 0.5 - Math.random());
      distractors = combined.slice(0, 3);
    }
  } else {
    // Single gender selected: keep options strictly within target gender
    distractors = candidates
      .filter(p => p.name !== target.name && p.gender === target.gender)
      .sort(() => 0.5 - Math.random())
      .slice(0, 3);
  }

  if (distractors.length < 3) return null;

  const options = [target, ...distractors].sort(() => 0.5 - Math.random());
  const correctIndex = options.findIndex(o => o.name === target.name);

  const winPct = (target.appearances > 0) ? ((target.wins / target.appearances) * 100).toFixed(0) : 0;
  const earliest = getEarliestSeasonLabel(gameState.activeSeasons);

  return {
    signature: `ssg_${target.name}`,
    type: 'stat_sheet_guess',
    category: 'BUCS Record Guesser',
    prompt: `Who recorded this official BUCS performance profile?`,
    context: `Competitive record recorded since ${earliest}`,
    statCard: {
      kicker: 'Official BUCS Performance Profile',
      goals: target.goals,
      appearances: target.appearances,
      gpg: target.goalsPerAppearance.toFixed(2),
      record: `${target.wins}W - ${target.draws}D - ${target.losses}L (${winPct}% Wins)`
    },
    options: options.map(p => ({
      title: toTitleCase(p.name),
      val: p.goals,
      displayVal: `${p.goals} Goals • ${p.appearances} Apps (${p.wins}W-${p.draws}D-${p.losses}L)`
    })),
    correctIndex: correctIndex,
    explanation: `${toTitleCase(target.name)} recorded ${target.goals} goals across ${target.appearances} appearances (${target.wins}W - ${target.draws}D - ${target.losses}L).`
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
    const seasonCode = (mSeason) => (typeof seasonMap !== 'undefined' && seasonMap[mSeason]) ? seasonMap[mSeason] : mSeason;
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

    if (canDoOpen && canDoFem) useOpen = rng() < 0.5;
    else if (canDoFem) useOpen = false;
    else if (!canDoOpen) {
      const openCount = players.filter(p => p.gender === 'Open').length;
      const femCount = players.filter(p => p.gender === 'Female').length;
      useOpen = openCount >= femCount;
    }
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

  const explA = selectedA.map(x => `${x.player.name} (${x.appsA} cap${x.appsA === 1 ? '' : 's'} 1s${x.appsB > 0 ? `, ${x.appsB} 2s` : ''})`).join(', ');
  const explB = selectedB.map(x => `${x.player.name} (${x.appsB} cap${x.appsB === 1 ? '' : 's'} 2s${x.appsA > 0 ? `, ${x.appsA} 1s` : ''})`).join(', ');

  return {
    signature: sig,
    type: 'squad_sorting',
    category: 'Squad Allocation • Most Games Played',
    prompt: `Assign each player to the team they have played more games for: ${squadA} or ${squadB}`,
    context: `Based on official BUCS match appearances recorded since ${earliest}`,
    squadA: squadA,
    squadB: squadB,
    players: chosenPlayers,
    explanation: `${explA} played more games for ${squadA}; ${explB} played more games for ${squadB}.`
  };
}

// 11. Precision Goal Slider (Hard Mode Expert Format: Single Campaign Season, ±1 Allowed)
function generatePrecisionSliderQuestion(players) {
  const candidates = [];
  players.forEach(p => {
    if (!p.perSeason) return;
    Object.keys(p.perSeason).forEach(s => {
      const sp = p.perSeason[s];
      if (sp.goals >= 3 && sp.appearances >= 2) {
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
    prompt: `Estimate ${toTitleCase(player.name)}'s total goals in the ${season} campaign`,
    context: `${teamSquad} (${season}) • ${stats.appearances} appearances • Team played ${teamGames} games that season (±1 goal accepted)`,
    player: player,
    season: season,
    actual: stats.goals,
    teamGames: teamGames,
    maxVal: maxVal,
    defaultVal: defaultVal,
    explanation: `${toTitleCase(player.name)} scored exactly ${stats.goals} goals in ${stats.appearances} caps during the ${season} campaign (team played ${teamGames} games that season).`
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

  if (candidates.length === 0) {
    const fallbackList = [
      { id: "sb_o1_cardiff_2026", team: "Bristol Open 1st Team", date: "07 Oct 2026", opp: "Cardiff Open 1st Team", venue: "Away", bristolScore: 19, oppScore: 9, result: "Win" },
      { id: "sb_o1_bath_2026", team: "Bristol Open 1st Team", date: "28 Oct 2026", opp: "Bath Open 1st Team", venue: "Away", bristolScore: 8, oppScore: 6, result: "Win" },
      { id: "sb_o2_aber_2025", team: "Bristol Open 2nd Team", date: "18 Oct 2025", opp: "Aberystwyth Open 1st Team", venue: "Home", bristolScore: 18, oppScore: 8, result: "Win" },
      { id: "sb_o1_oxford_2026", team: "Bristol Open 1st Team", date: "21 Oct 2026", opp: "Oxford Open 1st Team", venue: "Home", bristolScore: 14, oppScore: 8, result: "Win" },
      { id: "sb_w1_cardiff_2023", team: "Bristol Women's 1st Team", date: "22 Nov 2023", opp: "Cardiff Women's 1st Team", venue: "Home", bristolScore: 29, oppScore: 12, result: "Win" },
      { id: "sb_f1_exeter_2025", team: "Bristol Women's 1st Team", date: "22 Oct 2025", opp: "Exeter Women's 1st Team", venue: "Home", bristolScore: 22, oppScore: 7, result: "Win" },
      { id: "sb_f2_swansea_2026", team: "Bristol Women's 2nd Team", date: "07 Feb 2026", opp: "Swansea Women's 1st Team", venue: "Home", bristolScore: 13, oppScore: 14, result: "Loss" },
      { id: "sb_f1_cardiff_2026", team: "Bristol Women's 1st Team", date: "21 Oct 2026", opp: "Cardiff Women's 1st Team", venue: "Away", bristolScore: 9, oppScore: 13, result: "Loss" },
      { id: "sb_o1_cardiffmet_2025", team: "Bristol Open 1st Team", date: "08 Oct 2025", opp: "Cardiff Met Open 1st Team", venue: "Home", bristolScore: 17, oppScore: 6, result: "Win" }
    ];
    if (isDaily && category === 'mens') {
      candidates = fallbackList.filter(f => f.team.includes('Open'));
    } else if (isDaily && category === 'womens') {
      candidates = fallbackList.filter(f => f.team.includes("Women's"));
    } else {
      candidates = fallbackList;
    }
  }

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
    prompt: `Place the correct scores for both teams in this historic fixture`,
    context: `${m.team} vs ${m.opp} (${m.date} • ${m.venue})`,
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

  const seasonMap = { '21-22': '2021/22', '22-23': '2022/23', '23-24': '2023/24', '24-25': '2024/25', '25-26': '2025/26', '26-27': '2026/27' };

  let candidateMatches = MATCH_STATS.matches.filter(m => {
    if (!m.roster || !Array.isArray(m.roster)) return false;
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
      const seasonFiltered = candidateMatches.filter(m => {
        const fullSeason = seasonMap[m.season] || m.season;
        return gameState.activeSeasons.includes(fullSeason);
      });
      if (seasonFiltered.length > 0) {
        candidateMatches = seasonFiltered;
      }
    }
  }

  // Safety fallback if active squad filter was overly restrictive
  if (candidateMatches.length === 0 && !isDaily && gameState.activeTeams && gameState.activeTeams.length > 0) {
    candidateMatches = MATCH_STATS.matches.filter(m => {
      if (!m.roster || !Array.isArray(m.roster)) return false;
      const scorers = m.roster.filter(p => p && p.goals >= 1);
      return scorers.length >= 2 && squadMatchesActive(m.bristolTeam);
    });
  }

  if (candidateMatches.length === 0) return null;

  function tryBuildQuestion(m, checkRecentSig = true) {
    const stdSquad = standardizeSquad(m.bristolTeam);
    const seasonName = seasonMap[m.season] || m.season;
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
      prompt: `Which player scored ${targetGoals} goal${targetGoals === 1 ? '' : 's'} in this fixture to complete the scoresheet?`,
      context: `${m.bristolTeam || "Bristol"} vs ${m.opponent} • ${dateStr} • Final Score: ${scoreStr}`,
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

  const isFemale = (isDaily && category === 'womens') || (!isDaily && gameState.activeTeams.some(t => t.startsWith('Female') || t.startsWith("Women")));
  const isOpen = (isDaily && category === 'mens') || (!isDaily && gameState.activeTeams.some(t => t.startsWith('Open') || t.startsWith("Men")));

  let targetGender = 'Open';
  if (isDaily) {
    targetGender = category === 'womens' ? 'Female' : 'Open';
  } else {
    if (isFemale && !isOpen) targetGender = 'Female';
    else if (isOpen && !isFemale) targetGender = 'Open';
    else targetGender = rng() < 0.5 ? 'Open' : 'Female';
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
        prompt: `For which squad has ${d.player.name} made more official BUCS appearances?`,
        context: `${d.player.name} has represented both Bristol squads • Career appearances breakdown`,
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
        prompt: `Which of these players has represented BOTH Bristol's 1st Team and 2nd Team in official BUCS matches?`,
        context: `${targetGender === 'Female' ? "Women's" : "Open"} Squads • Multi-squad eligibility`,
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

  const allSeasons = (category === 'womens')
    ? ['2026/27', '2025/26', '2024/25', '2023/24']
    : ['2026/27', '2025/26', '2024/25', '2023/24', '2022/23'];
  const candidateSeasons = isDaily ? allSeasons : [...gameState.activeSeasons];
  if (candidateSeasons.length === 0) return null;

  const seasonCandidates = [];
  players.forEach(p => {
    if (isDaily) {
      if (category === 'mens' && p.gender !== 'Open') return;
      if (category === 'womens' && p.gender !== 'Female') return;
    }
    if (!p.perSeason) return;
    candidateSeasons.forEach(sName => {
      const sStat = p.perSeason[sName];
      if (sStat && sStat.goals >= 2 && sStat.appearances >= 2) {
        seasonCandidates.push({
          player: p,
          season: sName,
          goals: sStat.goals,
          appearances: sStat.appearances,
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
      prompt: `Did ${toTitleCase(p.name)} score Over or Under ${line} BUCS goals in the ${item.season} season?`,
      context: `${item.teams.join(', ')} • ${item.appearances} appearances in ${item.season}`,
      options: [
        {
          title: `OVER ${line}`,
          subtitle: `More than ${line} goals in ${item.season}`,
          val: 'OVER',
          displayVal: `${actualGoals} goals (OVER)`
        },
        {
          title: `UNDER ${line}`,
          subtitle: `Fewer than ${line} goals in ${item.season}`,
          val: 'UNDER',
          displayVal: `${actualGoals} goals (UNDER)`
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

  if (isDaily && category === 'womens') return null;

  let candidateMatches = MATCH_STATS.matches;
  if (isDaily && category === 'mens') {
    candidateMatches = candidateMatches.filter(m => (m.bristolTeam.toLowerCase().includes('open') || m.bristolTeam.toLowerCase().includes("men's")) && !m.bristolTeam.toLowerCase().includes("women"));
  } else if (!isDaily) {
    if (gameState.activeTeams && gameState.activeTeams.length > 0) {
      candidateMatches = candidateMatches.filter(m => squadMatchesActive(m.bristolTeam));
    }
    const seasonMap = { '21-22': '2021/22', '22-23': '2022/23', '23-24': '2023/24', '24-25': '2024/25', '25-26': '2025/26', '26-27': '2026/27' };
    if (gameState.activeSeasons && gameState.activeSeasons.length > 0) {
      candidateMatches = candidateMatches.filter(m => {
        const fullSeason = seasonMap[m.season] || m.season;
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
      prompt: `In Bristol's match vs ${m.opponent} on ${dateStr}, did ${toTitleCase(p.name)} score Over or Under ${line} goals?`,
      context: `${m.bristolTeam || "Bristol"} • Final Score: ${m.score || `${m.bristolScore} - ${m.oppScore}`} (${m.venue || ''})`,
      options: [
        {
          title: `OVER ${line}`,
          subtitle: `More than ${line} goals in this fixture`,
          val: 'OVER',
          displayVal: `${actualGoals} goals (OVER)`
        },
        {
          title: `UNDER ${line}`,
          subtitle: `Fewer than ${line} goals in this fixture`,
          val: 'UNDER',
          displayVal: `${actualGoals} goals (UNDER)`
        }
      ],
      correctIndex: correctIdx,
      explanation: `${toTitleCase(p.name)} scored ${actualGoals} goal${actualGoals === 1 ? '' : 's'} vs ${m.opponent} on ${dateStr} — ${isOver ? 'OVER' : 'UNDER'} the line of ${line}.`
    };
  }
  return null;
}

// Master Dispatcher (Includes 20% Sliding Card Priority, Expert Logic & Anti-Repeat Buffer)
function getNextQuestion() {
  if (gameState.gameMode === 'daily') {
    const dailyQ = gameState.dailyState.questions[gameState.dailyState.questionIndex];
    if (dailyQ) return dailyQ;
  }

  const isHard = (gameState.difficulty === 'hard') || (gameState.difficulty === 'increasing' && gameState.currentStreak >= 7);
  const allowed = gameState.allowedQTypes.filter(t => {
    if (t === 'precision_slider' || t === 'score_builder') return isHard;
    return true;
  });

  // Expert question on harder intervals: If on hard mode and nearing milestone/checkpoint
  const isBossLevelTime = isHard && (
    (gameState.gameMode === 'milestones' && gameState.milestoneState.intervalProgress === gameState.milestoneState.intervalLength - 1) ||
    (gameState.currentStreak > 0 && gameState.currentStreak % 4 === 0)
  );

  if (isBossLevelTime) {
    const bossPool = allowed.filter(t => t === 'precision_slider' || t === 'score_builder');
    if (bossPool.length > 0) {
      const bossType = bossPool[Math.floor(Math.random() * bossPool.length)];
      let qBoss = null;
      if (bossType === 'precision_slider') qBoss = generatePrecisionSliderQuestion(gameState.filteredPlayers);
      else if (bossType === 'score_builder') qBoss = generateScoreBuilderQuestion();
      if (qBoss) {
        recordQuestionSignature(qBoss.signature);
        return qBoss;
      }
    }
  }

  // Boost sliding/ordering question frequency to 20% if enabled
  if (allowed.includes('ordering') && Math.random() < 0.20) {
    const qOrder = generateOrderingQuestion(gameState.filteredPlayers);
    if (qOrder) {
      recordQuestionSignature(qOrder.signature);
      return qOrder;
    }
  }

  const types = [...allowed].sort(() => 0.5 - Math.random());
  
  for (const t of types) {
    let q = null;
    if (t === 'higher_peak_season') q = generateHigherPeakSeasonQuestion(gameState.filteredPlayers);
    else if (t === 'single_game_peak') q = generateSingleGamePeakQuestion();
    else if (t === 'game_top_scorer') q = generateGameTopScorerQuestion();
    else if (t === 'head_to_head') q = generateHeadToHeadQuestion(gameState.filteredPlayers);
    else if (t === 'squad_season_top_scorer') q = generateSquadSeasonTopScorerQuestion();
    else if (t === 'squad_season_highest_gpg') q = generateSquadSeasonHighestGpgQuestion();
    else if (t === 'efficiency_benchmark') q = generateEfficiencyBenchmarkQuestion(gameState.filteredPlayers);
    else if (t === 'fixture_high_scorer') q = generateFixtureHighScorerQuestion();
    else if (t === 'total_caps_comparison') q = generateTotalCapsQuestion(gameState.filteredPlayers);
    else if (t === 'century_milestone_race') q = generateCenturyMilestoneRaceQuestion(gameState.filteredPlayers);
    else if (t === 'season_scoring_jump') q = generateSeasonScoringJumpQuestion(gameState.filteredPlayers);
    else if (t === 'stat_sheet_guess') q = generateStatSheetGuessQuestion(gameState.filteredPlayers);
    else if (t === 'squad_sorting') q = generateSquadSortingQuestion(gameState.filteredPlayers);
    else if (t === 'group_combined') q = generateGroupCombinedQuestion(gameState.filteredPlayers);
    else if (t === 'ordering') q = generateOrderingQuestion(gameState.filteredPlayers);
    else if (t === 'season_peak') q = generateSeasonPeakQuestion(gameState.filteredPlayers);
    else if (t === 'match_trivia') q = generateMatchTriviaQuestion();
    else if (t === 'team_goal_differential') q = generateTeamGoalDifferentialQuestion();
    else if (t === 'team_opponent') q = generateTeamRecordQuestion();
    else if (t === 'squad_season_winrate') q = generateSquadSeasonWinRateQuestion(gameState.filteredTeams);
    else if (t === 'precision_slider' && isHard) q = generatePrecisionSliderQuestion(gameState.filteredPlayers);
    else if (t === 'score_builder' && isHard) q = generateScoreBuilderQuestion();
    else if (t === 'missing_starter') q = generateMissingStarterQuestion();
    else if (t === 'dual_citizen') q = generateDualCitizenQuestion(gameState.filteredPlayers);
    else if (t === 'over_under_season_goals') q = generateOverUnderSeasonGoalsQuestion(gameState.filteredPlayers);
    else if (t === 'over_under_game_goals') q = generateOverUnderGameGoalsQuestion();

    if (q) {
      recordQuestionSignature(q.signature);
      return q;
    }
  }

  const fallback = generateHeadToHeadQuestion(gameState.filteredPlayers);
  if (fallback) recordQuestionSignature(fallback.signature);
  return fallback;
}

function recordQuestionSignature(sig) {
  if (!sig || gameState.gameMode === 'daily') return;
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
  if (summary) summary.style.display = 'none';
  if (actionControlBar) actionControlBar.style.display = 'flex'; // Ensure action bar is visible
  updateSettingsVisibility();

  const streakLabelEl = document.querySelector('.streak-label');
  const hudStreakEl = document.getElementById('hudStreak');

  if (gameState.gameMode === 'daily') {
    if (streakLabelEl) streakLabelEl.textContent = 'Score';
    const dStrip = document.getElementById('dailyTimerStrip');
    const mSection = document.getElementById('milestoneTrackSection');
    const lContainer = document.getElementById('livesContainer');
    if (dStrip) dStrip.style.display = 'flex';
    if (mSection) mSection.style.display = 'none';
    if (lContainer) lContainer.style.display = 'none';

    const qNum = (gameState.dailyState && gameState.dailyState.questionIndex != null) ? (gameState.dailyState.questionIndex + 1) : 1;
    const curScore = (gameState.dailyState && gameState.dailyState.score != null) ? gameState.dailyState.score : 0;
    const progressEl = document.getElementById('dailyQuestionProgress');
    const cat = gameState.dailyCategory || 'mixed';
    const catName = cat === 'mens' ? "Men's" : (cat === 'womens' ? "Women's" : "Mixed");
    if (progressEl) progressEl.textContent = `${catName} Daily • Question ${qNum} of 5`;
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

  const q = getNextQuestion();
  if (!q) {
    alert("Insufficient data points matching this exact scope. Please enable additional squads or seasons in Settings.");
    return;
  }
  gameState.currentQuestion = q;

  document.getElementById('hudCategory').textContent = q.category;
  if (gameState.gameMode !== 'daily') {
    document.getElementById('hudStreak').textContent = gameState.currentStreak;
  }
  document.getElementById('questionPrompt').textContent = q.prompt;
  document.getElementById('questionDetail').textContent = q.context;

  const arena = document.getElementById('interactionArena');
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
  } else if (q.type === 'group_combined') {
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
        <div class="reveal-label">Official Metric</div>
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
        <span class="player-score-inline group-stat-reveal">${m.goals} goals</span>
      </div>
    `).join('');

    box.innerHTML = `
      <div class="group-box-label">${grp.name}</div>
      <div class="group-members-list">${membersHtml}</div>
      <div class="group-total-row">
        <div class="group-total-figure">${grp.total} Total Goals</div>
      </div>
    `;
    grid.appendChild(box);
  });

  container.appendChild(grid);
}

// Render Clean Ordering (Sliding Cards with Mobile Touch, Tap-to-Swap, and Move Arrows)
let selectedOrderBox = null;

function renderOrdering(q, container) {
  selectedOrderBox = null;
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
        <span class="order-index">${index + 1}</span>
        <div>
          <div class="order-name">${item.name}</div>
          <div class="order-team">${item.teams}</div>
        </div>
      </div>
      <div class="order-box-right">
        <div class="order-stat-val">${item.displayVal}</div>
        <div class="order-move-btns">
          <button type="button" class="order-move-btn" aria-label="Move Up" onclick="moveOrderBox('${item.id}', -1, event)">▲</button>
          <button type="button" class="order-move-btn" aria-label="Move Down" onclick="moveOrderBox('${item.id}', 1, event)">▼</button>
        </div>
      </div>
    `;

    // Tap-to-Swap for mobile & click
    box.onclick = (e) => {
      if (e.target.closest('.order-move-btn')) return;
      handleOrderBoxTap(box);
    };

    // Desktop HTML5 drag
    box.addEventListener('dragstart', () => box.classList.add('dragging'));
    box.addEventListener('dragend', () => {
      box.classList.remove('dragging');
      updateOrderIndices();
    });

    // Mobile Touch Drag Handlers
    box.addEventListener('touchstart', (e) => {
      if (e.target.closest('.order-move-btn')) return;
      box.classList.add('dragging');
    }, { passive: true });

    box.addEventListener('touchmove', (e) => {
      const touch = e.touches[0];
      if (!touch) return;
      const dragging = document.querySelector('.order-box.dragging');
      if (!dragging) return;
      e.preventDefault(); // Prevent page scroll while dragging card

      const after = getDragAfter(stack, touch.clientY);
      if (after == null) {
        stack.appendChild(dragging);
      } else if (after !== dragging) {
        stack.insertBefore(dragging, after);
      }
    }, { passive: false });

    box.addEventListener('touchend', () => {
      box.classList.remove('dragging');
      updateOrderIndices();
    });

    stack.appendChild(box);
  });

  stack.addEventListener('dragover', e => {
    e.preventDefault();
    const after = getDragAfter(stack, e.clientY);
    const dragging = document.querySelector('.dragging');
    if (!dragging) return;
    if (after == null) {
      stack.appendChild(dragging);
    } else {
      stack.insertBefore(dragging, after);
    }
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
  const current = [...document.querySelectorAll('.order-box')].map(b => b.dataset.id);
  const correct = gameState.currentQuestion.correctOrderIds;
  const isCorrect = JSON.stringify(current) === JSON.stringify(correct);
  processAnswer(isCorrect);
}

// --------------------------------------------------------------------------
// RENDERERS FOR DYNAMIC FORMATS & EXPERT TOPICS
// --------------------------------------------------------------------------

// 1. Stat Sheet Guess Renderer
function renderStatSheetGuess(q, container) {
  const card = document.createElement('div');
  card.className = 'blind-stat-card';
  card.innerHTML = `
    <div class="stat-card-header">${q.statCard.kicker || 'Official BUCS Performance Profile'}</div>
    <div class="stat-card-grid">
      <div class="stat-cell"><span class="cell-val">${q.statCard.goals}</span><span class="cell-lbl">Goals</span></div>
      <div class="stat-cell"><span class="cell-val">${q.statCard.appearances}</span><span class="cell-lbl">Caps / Apps</span></div>
      <div class="stat-cell"><span class="cell-val">${q.statCard.gpg}</span><span class="cell-lbl">Goals / Game</span></div>
      <div class="stat-cell"><span class="cell-val">${q.statCard.record}</span><span class="cell-lbl">Record</span></div>
    </div>
  `;
  container.appendChild(card);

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
        <div class="reveal-label">Official BUCS Record</div>
      </div>
    `;
    grid.appendChild(box);
  });

  container.appendChild(grid);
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

function renderSquadSorting(q, container) {
  sortingState = {
    selectedPlayer: null,
    assignments: { A: [], B: [] }
  };

  const wrap = document.createElement('div');
  wrap.className = 'sorting-container';

  const hint = document.createElement('div');
  hint.className = 'sorting-instruction-hint';
  hint.style.cssText = 'font-size: 0.82rem; color: var(--text-muted); margin-bottom: 12px; text-align: center;';
  hint.textContent = 'Click a player to select, then click a team box to allocate. Allocate each player to the team they played more games for.';
  wrap.appendChild(hint);

  const pool = document.createElement('div');
  pool.className = 'sorting-pool';
  pool.id = 'sortingPool';
  pool.onclick = () => {
    if (sortingState.selectedPlayer) {
      unassignSortingChip(sortingState.selectedPlayer);
    }
  };

  q.players.forEach(p => {
    const chip = document.createElement('div');
    chip.className = 'player-chip';
    chip.dataset.name = p.name;
    chip.textContent = p.name;
    chip.onclick = (e) => selectSortingChip(p.name, e);
    chip.ondblclick = (e) => {
      e.stopPropagation();
      unassignSortingChip(p.name);
    };
    pool.appendChild(chip);
  });

  wrap.appendChild(pool);

  const binsGrid = document.createElement('div');
  binsGrid.className = 'sorting-bins-grid';

  const binA = document.createElement('div');
  binA.className = 'sorting-bin';
  binA.id = 'bin-A';
  binA.onclick = () => placeSortingChip('A');
  binA.innerHTML = `
    <div class="sorting-bin-title">${q.squadA}</div>
    <div class="sorting-bin-items" id="binItems-A"></div>
  `;

  const binB = document.createElement('div');
  binB.className = 'sorting-bin';
  binB.id = 'bin-B';
  binB.onclick = () => placeSortingChip('B');
  binB.innerHTML = `
    <div class="sorting-bin-title">${q.squadB}</div>
    <div class="sorting-bin-items" id="binItems-B"></div>
  `;

  binsGrid.appendChild(binA);
  binsGrid.appendChild(binB);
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
  const totalAssigned = sortingState.assignments.A.length + sortingState.assignments.B.length;
  if (totalAssigned < 4) {
    alert("Please allocate all 4 players to a team before submitting.");
    return;
  }

  let allCorrect = true;
  q.players.forEach(p => {
    const assignedSquad = sortingState.assignments.A.includes(p.name) ? 'A' : 'B';
    if (assignedSquad !== p.squad) {
      allCorrect = false;
    }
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

  if (q.type === 'group_combined') {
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

  // Handle Daily Quiz Scoring & Progression
  if (gameState.gameMode === 'daily') {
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

    const isLast = gameState.dailyState.questionIndex >= (gameState.dailyState.totalQuestions - 1);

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
        mainBtn.textContent = 'Finish Daily Quiz & View Score 🏆';
        mainBtn.onclick = showDailyResults;
      } else {
        const nextQ = gameState.dailyState.questionIndex + 2;
        mainBtn.textContent = `Next Question (Q${nextQ} of 5) →`;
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
      
      // Did player complete the interval and earn a heart?
      if (gameState.milestoneState.intervalProgress >= gameState.milestoneState.intervalLength) {
        gameState.lives += 1;
        gameState.milestoneState.justEarnedHeart = true;
        milestoneBonusMsg = ' Milestone cleared! Extra life (+♥) awarded.';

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

    animateHeartBreak(() => {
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

  if (actionControlBar) actionControlBar.style.display = 'none';
  if (arena) arena.innerHTML = '';
  if (breakdownEl) breakdownEl.style.display = 'none';

  summary.style.display = 'block';

  const titleEl = document.getElementById('summaryTitle') || document.querySelector('#summaryPanel .summary-kicker');
  if (titleEl) titleEl.textContent = 'Series Concluded';

  const restartBtn = document.querySelector('#summaryPanel .summary-buttons button.outline-btn');
  if (restartBtn) restartBtn.textContent = 'Begin New Series';

  document.getElementById('finalStreakDisplay').textContent = `Final Streak: ${gameState.currentStreak}`;
  document.getElementById('finalPbDisplay').textContent = `Personal Best (${gameState.gameMode === 'milestones' ? 'Milestones' : 'Endless'}): ${gameState.highScores[gameState.gameMode]}`;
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

function generateDailyQuestionsForDate(dateStr, category = 'mixed') {
  // Build authoritative player pool for deterministic daily questions
  const allSeasons = ['2026/27', '2025/26', '2024/25', '2023/24', '2022/23'];
  let targetSquads = ['Open 1', 'Open 2', 'Female 1', 'Female 2'];
  if (category === 'mens') {
    targetSquads = ['Open 1', 'Open 2'];
  } else if (category === 'womens') {
    targetSquads = ['Female 1', 'Female 2'];
  }
  const dataset = buildDataset(allSeasons, targetSquads);
  let playersPool = (dataset && dataset.playerList && dataset.playerList.length > 0)
    ? dataset.playerList
    : (gameState.filteredPlayers || []);

  if (category === 'mens') {
    playersPool = playersPool.filter(p => p.gender === 'Open');
  } else if (category === 'womens') {
    playersPool = playersPool.filter(p => p.gender === 'Female');
  }

  const dayIndex = getDailyDayIndex(dateStr);

  // Group 1: 1v1 Player Comparison & Over/Under (Easy)
  // Rotates deterministically across: Higher Peak Season, Single Match Goal Peak (Open only), Total Caps, Over/Under Season Goals
  const g1Types = (category === 'womens')
    ? ['higher_peak_season', 'total_caps_comparison', 'over_under_season_goals']
    : ['higher_peak_season', 'single_game_peak', 'total_caps_comparison', 'over_under_season_goals'];
  const g1Type = g1Types[Math.abs(dayIndex) % g1Types.length];
  const rng1 = createSeededRNG(getDailySeed(dateStr + '_' + category + '_g1'));
  let q1 = null;
  if (g1Type === 'higher_peak_season') q1 = generateHigherPeakSeasonQuestion(playersPool, rng1, true, category);
  else if (g1Type === 'single_game_peak') q1 = generateSingleGamePeakQuestion(rng1, true, category);
  else if (g1Type === 'over_under_season_goals') q1 = generateOverUnderSeasonGoalsQuestion(playersPool, rng1, true, category);
  else q1 = generateTotalCapsQuestion(playersPool, rng1, true, category);
  if (!q1) q1 = generateHigherPeakSeasonQuestion(playersPool, rng1, true, category) || generateTotalCapsQuestion(playersPool, rng1, true, category);

  // Group 2: Squad & Season Benchmark Quad (Medium)
  // Rotates deterministically across: Squad Season Top Scorer, Squad Highest GPG, Efficiency Benchmark
  const g2Types = ['squad_season_top_scorer', 'squad_season_highest_gpg', 'efficiency_benchmark'];
  const g2Type = g2Types[Math.abs(dayIndex + 1) % g2Types.length];
  const rng2 = createSeededRNG(getDailySeed(dateStr + '_' + category + '_g2'));
  let q2 = null;
  if (g2Type === 'squad_season_top_scorer') q2 = generateSquadSeasonTopScorerQuestion(rng2, true, category);
  else if (g2Type === 'squad_season_highest_gpg') q2 = generateSquadSeasonHighestGpgQuestion(rng2, true, category);
  else q2 = generateEfficiencyBenchmarkQuestion(playersPool, rng2, true, category);
  if (!q2) q2 = generateSquadSeasonTopScorerQuestion(rng2, true, category) || generateEfficiencyBenchmarkQuestion(playersPool, rng2, true, category);

  // Group 3: Match / Fixture Scorer, Lineup Deduction or Squad Crossover (Medium-Hard)
  // For women: rotates across Fixture High Scorer, Squad Sorting, Dual Citizen
  // For men/mixed: rotates across Game Top Scorer, Fixture High Scorer, Squad Sorting, Dual Citizen, The Missing Starter, Over/Under Game Goals
  const g3Types = (category === 'womens')
    ? ['fixture_high_scorer', 'squad_sorting', 'dual_citizen']
    : ['game_top_scorer', 'fixture_high_scorer', 'squad_sorting', 'dual_citizen', 'missing_starter', 'over_under_game_goals'];
  const g3Type = g3Types[Math.abs(dayIndex + 2) % g3Types.length];
  const rng3 = createSeededRNG(getDailySeed(dateStr + '_' + category + '_g3'));
  let q3 = null;
  if (g3Type === 'game_top_scorer') q3 = generateGameTopScorerQuestion(rng3, true, category);
  else if (g3Type === 'fixture_high_scorer') q3 = generateFixtureHighScorerQuestion(rng3, true, category);
  else if (g3Type === 'squad_sorting') q3 = generateSquadSortingQuestion(playersPool, rng3, true, category);
  else if (g3Type === 'dual_citizen') q3 = generateDualCitizenQuestion(playersPool, rng3, true, category);
  else if (g3Type === 'missing_starter') q3 = generateMissingStarterQuestion(rng3, true, category);
  else if (g3Type === 'over_under_game_goals') q3 = generateOverUnderGameGoalsQuestion(rng3, true, category);
  if (!q3) q3 = generateFixtureHighScorerQuestion(rng3, true, category) || generateSquadSortingQuestion(playersPool, rng3, true, category);

  // Group 4: Analytical Milestone & Progression (Hard)
  // Rotates deterministically: century_milestone_race is Open/Men only because MATCH_STATS.milestones has no female records
  const g4Types = (category === 'womens')
    ? ['ordering', 'season_scoring_jump']
    : ['century_milestone_race', 'ordering', 'season_scoring_jump'];
  const g4Type = g4Types[Math.abs(dayIndex + 3) % g4Types.length];
  const rng4 = createSeededRNG(getDailySeed(dateStr + '_' + category + '_g4'));
  let q4 = null;
  if (g4Type === 'century_milestone_race') q4 = generateCenturyMilestoneRaceQuestion(playersPool, rng4, true, category);
  else if (g4Type === 'ordering') q4 = generateOrderingQuestion(playersPool, rng4, true, category);
  else q4 = generateSeasonScoringJumpQuestion(playersPool, rng4, true, category);
  if (!q4) q4 = generateOrderingQuestion(playersPool, rng4, true, category) || generateSeasonScoringJumpQuestion(playersPool, rng4, true, category);

  // Group 5: Match Score Builder (Hard - Score Guesser)
  // Predict final match score (Bristol score & Opponent score)
  const rng5 = createSeededRNG(getDailySeed(dateStr + '_' + category + '_g5'));
  let q5 = generateScoreBuilderQuestion(rng5, true, category);
  if (!q5) q5 = generateOrderingQuestion(playersPool, rng5, true, category) || generateSquadSortingQuestion(playersPool, rng5, true, category);

  return [q1, q2, q3, q4, q5].filter(Boolean);
}

function startDailyQuiz() {
  const modal = document.getElementById('settingsModal');
  if (modal) modal.style.display = 'none';

  // Ensure baseline data is loaded
  if (!gameState.filteredPlayers || gameState.filteredPlayers.length === 0) {
    applyFiltersLive(false);
  }

  const category = gameState.dailyCategory || 'mixed';
  const dateStr = getDailyDateStr();
  const cacheKey = `bristol_daily_quiz_questions_v3_${dateStr}_${category}`;
  let dailyQuestions = null;

  try {
    const cached = localStorage.getItem(cacheKey);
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
    try {
      localStorage.setItem(cacheKey, JSON.stringify(dailyQuestions));
    } catch (e) {}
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
  if (actionControlBar) actionControlBar.style.display = 'none';
  if (arena) arena.innerHTML = '';

  const dState = gameState.dailyState;
  const totalScore = dState.score;
  const correctCount = dState.results.filter(r => r.isCorrect).length;
  const totalTimeSec = dState.results.reduce((acc, r) => acc + (r.elapsed || 0), 0);
  const timeMin = Math.floor(totalTimeSec / 60);
  const timeSec = Math.round(totalTimeSec % 60);
  const timeFormatted = timeMin > 0 ? `${timeMin}m ${timeSec}s` : `${timeSec}s`;
  const emojiRecap = dState.results.map(r => r.isCorrect ? '🟩' : '🟥').join('');

  const cat = dState.category || gameState.dailyCategory || 'mixed';
  const catLabel = cat === 'mens' ? "Men's" : (cat === 'womens' ? "Women's" : "Mixed");

  const dStr = dState.dateStr || getDailyDateStr();
  const attemptsKey = `bristol_daily_attempts_${dStr}_${cat}`;
  const firstScoreKey = `bristol_daily_first_score_${dStr}_${cat}`;
  const legacyScoreKey = `bristol_daily_score_${dStr}_${cat}`;

  let attempts = parseInt(localStorage.getItem(attemptsKey) || '0', 10);
  attempts += 1;
  try {
    localStorage.setItem(attemptsKey, attempts.toString());
  } catch (e) {}

  const isFirstAttempt = (attempts === 1) && !localStorage.getItem(firstScoreKey);
  let officialFirstScore = totalScore;

  if (isFirstAttempt) {
    try {
      localStorage.setItem(firstScoreKey, totalScore.toString());
      localStorage.setItem(legacyScoreKey, totalScore.toString());
      const allTimeDaily = parseInt(localStorage.getItem('bristol_waterpolo_record_daily') || '0', 10);
      if (totalScore > allTimeDaily) {
        localStorage.setItem('bristol_waterpolo_record_daily', totalScore.toString());
        gameState.highScores.daily = totalScore;
      }
    } catch (e) {}
  } else {
    officialFirstScore = getDailyFirstAttemptScore(dStr, cat);
    if (officialFirstScore === null) {
      officialFirstScore = totalScore;
      try {
        localStorage.setItem(firstScoreKey, totalScore.toString());
      } catch (e) {}
    }
  }

  updateTopRecordUI();
  updateHomeUI();

  const titleEl = document.getElementById('summaryTitle') || document.querySelector('#summaryPanel .summary-kicker');
  if (titleEl) titleEl.textContent = `${catLabel} Daily Quiz Complete!`;

  const restartBtn = document.querySelector('#summaryPanel .summary-buttons button.outline-btn');
  if (restartBtn) restartBtn.textContent = `Replay Today's ${catLabel} Daily`;

  const attemptNotice = isFirstAttempt 
    ? `⭐ 1st Attempt (Official Daily High Score)` 
    : `🔁 Attempt #${attempts} (Official 1st Attempt: ${officialFirstScore}/500)`;

  document.getElementById('finalStreakDisplay').textContent = `Total Score: ${totalScore} / 500 Points`;
  document.getElementById('finalPbDisplay').textContent = `${catLabel} Daily • ${attemptNotice} • Date: ${dState.dateStr} • Time: ${timeFormatted}`;

  const breakdownEl = document.getElementById('summaryBreakdown');
  if (breakdownEl) {
    breakdownEl.style.display = 'block';
    const accuracyPct = Math.round((correctCount / 5) * 100);
    const shareAttemptTag = isFirstAttempt ? `(1st Attempt)` : `(Attempt #${attempts} • Official: ${officialFirstScore}/500)`;
    const shareText = `UBSWPC Mastermind Daily (${catLabel}) — ${dState.dateStr}\nScore: ${totalScore}/500 (${correctCount}/5) ${shareAttemptTag} ⏱️ ${timeFormatted}\n${emojiRecap}`;

    const rowsHtml = dState.results.map((r, i) => `
      <div class="daily-breakdown-row">
        <span class="breakdown-qnum">Q${i + 1}</span>
        <span class="breakdown-qtext" title="${(r.prompt || '').replace(/"/g, '&quot;')}">${r.prompt || `Question ${i + 1}`}</span>
        <span class="breakdown-qscore ${r.isCorrect ? 'correct' : 'incorrect'}">
          ${r.isCorrect ? `🟩 +${r.pts} pts` : `🟥 0 pts`}
          <span class="breakdown-qtime">(${r.elapsed ? r.elapsed.toFixed(1) : '0.0'}s)</span>
        </span>
      </div>
    `).join('');

    breakdownEl.innerHTML = `
      <div class="daily-results-card">
        <div class="daily-score-badge">${totalScore} <span style="font-size: 1.1rem; color: var(--mid-gray);">/ 500</span></div>
        <div style="font-size: 0.82rem; font-weight: 600; color: ${isFirstAttempt ? '#3fb950' : 'var(--mid-gray)'}; margin: 2px 0 8px 0;">${attemptNotice}</div>
        <div style="font-size: 1.5rem; letter-spacing: 4px; margin: 4px 0;">${emojiRecap}</div>
        <div class="daily-summary-grid">
          <div class="daily-summary-item">
            <div class="daily-summary-label">Category</div>
            <div class="daily-summary-val">${catLabel}</div>
          </div>
          <div class="daily-summary-item">
            <div class="daily-summary-label">Accuracy</div>
            <div class="daily-summary-val">${correctCount} of 5 (${accuracyPct}%)</div>
          </div>
          <div class="daily-summary-item">
            <div class="daily-summary-label">Total Time</div>
            <div class="daily-summary-val">${timeFormatted}</div>
          </div>
        </div>

        <div class="daily-breakdown-header" style="margin-top: 16px;">Question Breakdown</div>
        <div class="daily-breakdown-list">
          ${rowsHtml}
        </div>

        <div class="daily-share-box" id="dailyShareText">${shareText.replace(/\n/g, '<br>')}</div>
        <button class="primary-btn full-btn" onclick="copyDailyResults()" id="copyDailyBtn" style="margin-top: 10px;">📋 Copy Results</button>
      </div>
    `;
  }

  if (summary) summary.style.display = 'block';
  document.getElementById('gameplayContainer').style.display = 'block';
  document.getElementById('homeScreen').style.display = 'none';
}

function copyDailyResults() {
  const shareTextEl = document.getElementById('dailyShareText');
  if (!shareTextEl) return;
  const text = shareTextEl.textContent;
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(text).then(() => {
      const btn = document.getElementById('copyDailyBtn');
      if (btn) btn.textContent = '✅ Copied to Clipboard!';
      setTimeout(() => { if (btn) btn.textContent = '📋 Copy Results'; }, 2000);
    });
  } else {
    alert("Results ready to copy:\n\n" + text);
  }
}