import {
  TILE_SIZE,
  MAP_COLS,
  MAP_ROWS,
  PLAYER_SPAWN,
  isSolid,
  getEndpointAt,
  getGymLeaderAt,
  getGymPortalAt,
  isGymUnlocked,
  preloadOverworldSprites,
  renderMap,
  renderPlayerSprite,
} from './engine/map.js?v=2';
import { BattleManager } from './engine/battle.js?v=2';
import { SoundEngine } from './engine/audio.js?v=2';

const SAVE_KEY = 'vulnquest_save_v1';
const MOVE_DURATION_MS = 155;
const BUMP_DURATION_MS = 140;
const TYPEWRITER_MS = 16;

const DIR_DELTAS = Object.freeze({
  up: { dx: 0, dy: -1 },
  down: { dx: 0, dy: 1 },
  left: { dx: -1, dy: 0 },
  right: { dx: 1, dy: 0 },
});

const KEY_TO_DIR = Object.freeze({
  ArrowUp: 'up',
  KeyW: 'up',
  arrowup: 'up',
  w: 'up',
  ArrowDown: 'down',
  KeyS: 'down',
  arrowdown: 'down',
  s: 'down',
  ArrowLeft: 'left',
  KeyA: 'left',
  arrowleft: 'left',
  a: 'left',
  ArrowRight: 'right',
  KeyD: 'right',
  arrowright: 'right',
  d: 'right',
});

function resolveDirection(event) {
  if (event.code && KEY_TO_DIR[event.code]) {
    return KEY_TO_DIR[event.code];
  }
  if (event.key) {
    return KEY_TO_DIR[event.key.toLowerCase()] || null;
  }
  return null;
}

function loadSaveData() {
  try {
    const raw = window.localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

function writeSaveData(payload) {
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode exceptions cleanly
  }
}

function eraseSaveData() {
  try {
    window.localStorage.removeItem(SAVE_KEY);
  } catch {
    // Ignore storage errors cleanly
  }
}

class DialogueController {
  constructor() {
    this.boxEl = document.getElementById('dialogue-box');
    this.tagEl = document.getElementById('dialogue-tag');
    this.portraitEl = document.getElementById('dialogue-portrait');
    this.textEl = document.getElementById('dialogue-text');
    this.cursorEl = document.getElementById('dialogue-cursor');

    this.visible = false;
    this.fullText = '';
    this.charIndex = 0;
    this.elapsed = 0;
    this.isTyping = false;
    this.onConfirm = null;

    this.portraitEl.addEventListener('error', () => {
      this.clearPortrait();
    });
    this.clearPortrait();
  }

  clearPortrait() {
    this.portraitEl.style.display = 'none';
    this.portraitEl.hidden = true;
    this.portraitEl.removeAttribute('src');
    this.portraitEl.alt = '';
    this.portraitEl.classList.remove('visible');
    this.portraitEl.setAttribute('aria-hidden', 'true');
  }

  show(tag, text, options = {}) {
    this.visible = true;
    this.fullText = text;
    this.charIndex = 0;
    this.elapsed = 0;
    this.isTyping = true;
    this.onConfirm = typeof options.onConfirm === 'function' ? options.onConfirm : null;

    if (options.portrait) {
      this.portraitEl.alt = tag;
      this.portraitEl.src = options.portrait;
      this.portraitEl.hidden = false;
      this.portraitEl.style.display = 'block';
      this.portraitEl.classList.add('visible');
      this.portraitEl.setAttribute('aria-hidden', 'false');
    } else {
      this.clearPortrait();
    }

    this.tagEl.textContent = tag;
    this.textEl.textContent = '';
    this.cursorEl.classList.remove('ready');
    this.boxEl.classList.add('visible');
  }

  finishTyping() {
    if (!this.isTyping) return;
    this.charIndex = this.fullText.length;
    this.textEl.textContent = this.fullText;
    this.isTyping = false;
    this.cursorEl.classList.add('ready');
  }

  hide() {
    this.visible = false;
    this.isTyping = false;
    this.onConfirm = null;
    this.clearPortrait();
    this.boxEl.classList.remove('visible');
    this.cursorEl.classList.remove('ready');
  }

  update(dt) {
    if (!this.visible || !this.isTyping) return;
    this.elapsed += dt;
    const targetChars = Math.floor(this.elapsed / TYPEWRITER_MS);
    if (targetChars > this.charIndex) {
      this.charIndex = Math.min(targetChars, this.fullText.length);
      this.textEl.textContent = this.fullText.slice(0, this.charIndex);
      if (this.charIndex >= this.fullText.length) {
        this.isTyping = false;
        this.cursorEl.classList.add('ready');
      }
    }
  }
}

class VulnDexController {
  constructor(vulnerabilities, sound) {
    this.vulnerabilities = vulnerabilities;
    this.sound = sound;
    this.caughtIds = new Set();
    this.open = false;
    this.selectedIndex = 0;

    this.modalEl = document.getElementById('vulndex-modal');
    this.listEl = document.getElementById('vulndex-list');
    this.detailEl = document.getElementById('vulndex-detail');
    this.progressEl = document.getElementById('vulndex-progress');
    this.hudBtnEl = document.getElementById('vulndex-btn');
    this.closeBtnEl = document.getElementById('vulndex-close-btn');

    this.hudBtnEl.addEventListener('click', () => this.toggle());
    this.closeBtnEl.addEventListener('click', () => this.close());
    this.updateCounters();
  }

  addCapturedById(vulnId) {
    if (!vulnId) return;
    const idx = this.vulnerabilities.findIndex((item) => item.id === vulnId);
    if (idx === -1) return;
    this.caughtIds.add(vulnId);
    this.selectedIndex = idx;
    this.updateCounters();
    if (this.open) {
      this.render();
    }
  }

  updateCounters() {
    const total = this.vulnerabilities.length;
    const caught = this.caughtIds.size;
    this.hudBtnEl.textContent = `VULNDEX: ${caught}/${total}`;
    this.progressEl.textContent = `${caught}/${total} CAUGHT`;
  }

  toggle() {
    if (this.open) {
      this.close();
    } else {
      this.show();
    }
  }

  show() {
    this.sound.playUiBlip();
    this.open = true;
    this.modalEl.classList.add('visible');
    this.modalEl.setAttribute('aria-hidden', 'false');
    this.render();
  }

  close() {
    if (this.open) {
      this.sound.playUiBlip();
    }
    this.open = false;
    this.modalEl.classList.remove('visible');
    this.modalEl.setAttribute('aria-hidden', 'true');
  }

  moveSelection(delta) {
    if (!this.open || this.vulnerabilities.length === 0) return;
    const len = this.vulnerabilities.length;
    this.selectedIndex = (this.selectedIndex + delta + len) % len;
    this.sound.playUiBlip();
    this.render();
  }

  makeField(label, value) {
    const wrapper = document.createElement('div');
    wrapper.className = 'dex-field';
    const strong = document.createElement('strong');
    strong.textContent = label;
    const body = document.createElement('span');
    body.textContent = value;
    wrapper.append(strong, body);
    return wrapper;
  }

  render() {
    this.updateCounters();
    this.listEl.textContent = '';

    this.vulnerabilities.forEach((vuln, idx) => {
      const isCaught = this.caughtIds.has(vuln.id);
      const li = document.createElement('li');
      li.className = `vulndex-item${idx === this.selectedIndex ? ' selected' : ''}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(idx === this.selectedIndex));

      const num = String(idx + 1).padStart(3, '0');
      const nameSpan = document.createElement('span');
      nameSpan.className = 'vulndex-item-name';
      nameSpan.textContent = `#${num} ${isCaught ? vuln.name : '???'}`;

      const badgeSpan = document.createElement('span');
      badgeSpan.className = `vulndex-item-badge ${isCaught ? 'caught' : 'locked'}`;
      badgeSpan.textContent = isCaught ? 'CAUGHT' : 'LOCKED';

      li.append(nameSpan, badgeSpan);
      li.addEventListener('click', () => {
        this.selectedIndex = idx;
        this.sound.playUiBlip();
        this.render();
      });
      this.listEl.appendChild(li);
    });

    this.detailEl.textContent = '';
    const selected = this.vulnerabilities[this.selectedIndex];
    if (!selected) return;

    const isCaught = this.caughtIds.has(selected.id);
    const num = String(this.selectedIndex + 1).padStart(3, '0');

    const head = document.createElement('div');
    head.className = 'dex-detail-head';

    const title = document.createElement('h3');
    title.className = 'dex-detail-title';
    title.textContent = `#${num} ${isCaught ? selected.name : '???'}`;

    const sev = document.createElement('span');
    const sevLower = selected.severity.toLowerCase();
    sev.className = `severity-badge${isCaught && (sevLower === 'critical' || sevLower === 'medium') ? ` ${sevLower}` : ''}`;
    sev.textContent = isCaught ? selected.severity : '???';

    head.append(title, sev);
    this.detailEl.appendChild(head);

    if (isCaught) {
      this.detailEl.append(
        this.makeField('OWASP Category', selected.owaspCategory),
        this.makeField('Effective Tactics (Weak Moves)', selected.weakMoves.join(', ')),
        this.makeField('WAF Trigger (Noisy Moves)', selected.noisyMoves.join(', ')),
        this.makeField('PoC Summary', selected.pocSummary),
        this.makeField('Remediation', selected.remediation)
      );
    } else {
      const lockedBox = document.createElement('div');
      lockedBox.className = 'dex-locked-box';
      lockedBox.textContent =
        '??? — Encounter this vulnerability on a glowing Startup HQ endpoint and capture it with a PoC Ball to unlock PoC telemetry and remediation.';
      this.detailEl.append(
        this.makeField('OWASP Category', '???'),
        this.makeField('PoC Summary', '???'),
        this.makeField('Remediation', '???'),
        lockedBox
      );
    }
  }
}

async function fetchJson(path) {
  const response = await fetch(path);
  if (!response.ok) {
    throw new Error(`Failed to load ${path} (${response.status})`);
  }
  return response.json();
}

async function initGame() {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const startScreenEl = document.getElementById('start-screen');
  const startBtnEl = document.getElementById('start-btn');
  const startSaveInfoEl = document.getElementById('start-save-info');

  const hudBarEl = document.getElementById('hud-bar');
  const scanCounterEl = document.getElementById('scan-counter');
  const badgeSlots = Array.from(document.querySelectorAll('#badge-case .badge-slot'));
  const muteBtnEl = document.getElementById('mute-btn');
  const resetBtnEl = document.getElementById('reset-btn');

  const resetModalEl = document.getElementById('reset-modal');
  const confirmResetBtn = document.getElementById('confirm-reset-btn');
  const cancelResetBtn = document.getElementById('cancel-reset-btn');

  // Battle UI DOM refs
  const battleUiEl = document.getElementById('battle-ui');
  const enemyNameEl = document.getElementById('enemy-name');
  const enemyStageBadgeEl = document.getElementById('enemy-stage-badge');
  const enemySeverityEl = document.getElementById('enemy-severity');
  const enemyCategoryEl = document.getElementById('enemy-category');
  const verifBarEl = document.getElementById('verification-bar');
  const verifValEl = document.getElementById('verification-value');
  const wafBarEl = document.getElementById('waf-bar');
  const wafValEl = document.getElementById('waf-value');
  const captureOddsEl = document.getElementById('capture-odds');
  const wafRuleBadgeEl = document.getElementById('waf-rule-badge');
  const artifactBadgeEl = document.getElementById('artifact-badge');
  const battleLogEl = document.getElementById('battle-log');
  const battlePortraitEl = document.getElementById('battle-portrait');
  const battleContinueBtn = document.getElementById('battle-continue-btn');
  const moveButtons = Array.from(document.querySelectorAll('#battle-moves .move-btn'));
  const artifactMoveBtn = document.getElementById('artifact-move-btn');
  const artifactMoveTitleEl = document.getElementById('artifact-move-title');

  let vulnerabilities = [];
  let bosses = [];
  try {
    [vulnerabilities, bosses] = await Promise.all([
      fetchJson('./data/vulnerabilities.json?v=2'),
      fetchJson('./data/bosses.json?v=2'),
    ]);
  } catch (err) {
    console.error(err);
  }

  const saved = loadSaveData();
  const sound = new SoundEngine(Boolean(saved?.muted));
  const bossById = new Map(bosses.map((boss) => [boss.id, boss]));
  const dialogue = new DialogueController();
  const vulndex = new VulnDexController(vulnerabilities, sound);

  const scannedIds = new Set();
  const earnedBadges = new Set();
  const heldDirs = [];
  const queuedDirs = [];

  let gameStarted = false;
  let resetConfirmOpen = false;

  const player = {
    tileX: PLAYER_SPAWN.col,
    tileY: PLAYER_SPAWN.row,
    pixelX: PLAYER_SPAWN.col * TILE_SIZE,
    pixelY: PLAYER_SPAWN.row * TILE_SIZE,
    startX: PLAYER_SPAWN.col * TILE_SIZE,
    startY: PLAYER_SPAWN.row * TILE_SIZE,
    targetX: PLAYER_SPAWN.col * TILE_SIZE,
    targetY: PLAYER_SPAWN.row * TILE_SIZE,
    dir: PLAYER_SPAWN.dir,
    isMoving: false,
    moveElapsed: 0,
    animTimer: 0,
    bumpTimer: 0,
    bumpDir: PLAYER_SPAWN.dir,
  };

  function restoreSavedState() {
    if (!saved) return;
    if (Array.isArray(saved.earnedBadges)) {
      for (const b of saved.earnedBadges) {
        if (typeof b === 'string') earnedBadges.add(b);
      }
    }
    if (Array.isArray(saved.scannedIds)) {
      for (const s of saved.scannedIds) {
        if (typeof s === 'string') scannedIds.add(s);
      }
    }
    if (Array.isArray(saved.caughtIds)) {
      for (const c of saved.caughtIds) {
        if (typeof c === 'string') vulndex.addCapturedById(c);
      }
    }

    const sx = Number.isInteger(saved.tileX) ? saved.tileX : PLAYER_SPAWN.col;
    const sy = Number.isInteger(saved.tileY) ? saved.tileY : PLAYER_SPAWN.row;
    const validPos =
      sx >= 0 &&
      sx < MAP_COLS &&
      sy >= 0 &&
      sy < MAP_ROWS &&
      !isSolid(sx, sy, earnedBadges);

    if (validPos) {
      player.tileX = sx;
      player.tileY = sy;
      player.pixelX = sx * TILE_SIZE;
      player.pixelY = sy * TILE_SIZE;
      player.startX = player.pixelX;
      player.startY = player.pixelY;
      player.targetX = player.pixelX;
      player.targetY = player.pixelY;
    }

    if (saved.dir && DIR_DELTAS[saved.dir]) {
      player.dir = saved.dir;
      player.bumpDir = saved.dir;
    }
  }

  function persistProgress() {
    writeSaveData({
      tileX: player.tileX,
      tileY: player.tileY,
      dir: player.dir,
      caughtIds: Array.from(vulndex.caughtIds),
      earnedBadges: Array.from(earnedBadges),
      scannedIds: Array.from(scannedIds),
      muted: sound.isMuted(),
    });
  }

  function updateMuteButton() {
    const muted = sound.isMuted();
    muteBtnEl.textContent = muted ? 'SFX: OFF' : 'SFX: ON';
    muteBtnEl.classList.toggle('muted', muted);
    muteBtnEl.setAttribute('aria-pressed', String(muted));
  }

  function toggleAudioMute() {
    sound.toggleMute();
    updateMuteButton();
    persistProgress();
  }

  function clearInputs() {
    heldDirs.length = 0;
    queuedDirs.length = 0;
  }

  function updateScanCounter() {
    scanCounterEl.textContent = `ENDPOINTS: ${scannedIds.size}/3`;
  }

  function updateBadgeCase() {
    for (const slot of badgeSlots) {
      slot.classList.toggle('earned', earnedBadges.has(slot.dataset.badge));
    }
  }

  function updateStartSaveBanner() {
    if (!saved) {
      startSaveInfoEl.textContent = 'NEW MISSION • STARTUP HQ';
      return;
    }
    const caught = vulndex.caughtIds.size;
    const badges = earnedBadges.size;
    startSaveInfoEl.textContent = `CONTINUE MISSION • ${caught}/${vulnerabilities.length} VULNDEX • ${badges}/4 BADGES`;
  }

  function beginGame() {
    if (gameStarted) return;
    gameStarted = true;
    sound.unlock();
    sound.playCaptureChime();
    startScreenEl.classList.remove('visible');
    hudBarEl.classList.remove('hidden');

    if (saved && (vulndex.caughtIds.size > 0 || earnedBadges.size > 0 || player.tileX !== PLAYER_SPAWN.col || player.tileY !== PLAYER_SPAWN.row)) {
      dialogue.show(
        'SYS // SAVE RESTORED',
        `Welcome back, Pentester! Restored ${vulndex.caughtIds.size}/${vulnerabilities.length} VulnDex & ${earnedBadges.size}/4 Badges at (${player.tileX}, ${player.tileY}).`
      );
    } else {
      dialogue.show(
        'SYS // STARTUP HQ',
        'Enter GYM 1 (Clara) or probe glowing endpoints! Earn badges sequentially to unlock Gyms 2-4.'
      );
    }
    canvas.focus({ preventScroll: true });
  }

  function openResetConfirm() {
    clearInputs();
    sound.playUiBlip();
    resetConfirmOpen = true;
    resetModalEl.classList.add('visible');
    resetModalEl.setAttribute('aria-hidden', 'false');
  }

  function closeResetConfirm() {
    if (resetConfirmOpen) {
      sound.playUiBlip();
    }
    resetConfirmOpen = false;
    resetModalEl.classList.remove('visible');
    resetModalEl.setAttribute('aria-hidden', 'true');
    canvas.focus({ preventScroll: true });
  }

  function performResetSave() {
    eraseSaveData();
    vulndex.caughtIds.clear();
    vulndex.selectedIndex = 0;
    vulndex.updateCounters();
    if (vulndex.open) vulndex.render();

    earnedBadges.clear();
    scannedIds.clear();
    updateBadgeCase();
    updateScanCounter();

    player.isMoving = false;
    player.animTimer = 0;
    player.bumpTimer = 0;
    player.tileX = PLAYER_SPAWN.col;
    player.tileY = PLAYER_SPAWN.row;
    player.dir = PLAYER_SPAWN.dir;
    player.bumpDir = PLAYER_SPAWN.dir;
    player.pixelX = PLAYER_SPAWN.col * TILE_SIZE;
    player.pixelY = PLAYER_SPAWN.row * TILE_SIZE;
    player.startX = player.pixelX;
    player.startY = player.pixelY;
    player.targetX = player.pixelX;
    player.targetY = player.pixelY;

    closeResetConfirm();
    dialogue.show(
      'SYS // SAVE RESET',
      'Save data erased! Starting fresh in Startup HQ at spawn.'
    );
  }

  restoreSavedState();
  updateMuteButton();
  updateScanCounter();
  updateBadgeCase();
  vulndex.updateCounters();
  updateStartSaveBanner();

  startBtnEl.addEventListener('click', (e) => {
    e.stopPropagation();
    beginGame();
  });
  startScreenEl.addEventListener('click', beginGame);
  muteBtnEl.addEventListener('click', toggleAudioMute);
  resetBtnEl.addEventListener('click', openResetConfirm);
  cancelResetBtn.addEventListener('click', closeResetConfirm);
  confirmResetBtn.addEventListener('click', performResetSave);

  function pickVulnerabilityForEndpoint(endpoint) {
    if (vulnerabilities.length === 0) return null;
    const pool = vulnerabilities.filter(
      (v) => Array.isArray(v.endpoints) && v.endpoints.includes(endpoint.id)
    );
    const uncaughtInPool = pool.filter((v) => !vulndex.caughtIds.has(v.id));
    if (uncaughtInPool.length > 0) {
      return uncaughtInPool[0];
    }
    const anyUncaught = vulnerabilities.filter((v) => !vulndex.caughtIds.has(v.id));
    if (anyUncaught.length > 0) {
      return anyUncaught[0];
    }
    const candidates = pool.length > 0 ? pool : vulnerabilities;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function syncBattleUI(state) {
    const showOverlay = state.active && state.phase !== 'transition';
    battleUiEl.classList.toggle('visible', showOverlay);
    battleUiEl.setAttribute('aria-hidden', String(!showOverlay));
    hudBarEl.classList.toggle('hidden', !gameStarted || state.active);

    if (!showOverlay || !state.vuln) return;

    enemyNameEl.textContent = state.vuln.name;
    enemyCategoryEl.textContent = state.boss
      ? `GYM ${state.boss.gymNumber} (${state.boss.leaderName}) • ${state.vuln.owaspCategory}`
      : `${state.vuln.owaspCategory} • ${state.endpoint.route}`;

    if (state.boss) {
      enemyStageBadgeEl.textContent = `STAGE ${state.stageIndex + 1}/${state.totalStages}`;
      enemyStageBadgeEl.classList.add('visible');
    } else {
      enemyStageBadgeEl.classList.remove('visible');
    }

    const sevLower = state.vuln.severity.toLowerCase();
    enemySeverityEl.textContent = state.vuln.severity;
    enemySeverityEl.className = `severity-badge${sevLower === 'critical' || sevLower === 'medium' ? ` ${sevLower}` : ''}`;

    verifBarEl.style.width = `${state.verification}%`;
    verifBarEl.className = `meter-fill verif-fill${state.verification <= 25 ? ' low' : state.verification <= 55 ? ' mid' : ''}`;
    verifValEl.textContent = `${state.verification}%`;

    wafBarEl.style.width = `${state.wafAlert}%`;
    wafBarEl.className = `meter-fill waf-fill${state.wafAlert >= 80 ? ' danger' : state.wafAlert >= 50 ? ' warn' : ''}`;
    wafValEl.textContent = `${state.wafAlert}%`;

    captureOddsEl.textContent = `PoC: ${Math.round(state.captureOdds * 100)}%`;

    if (state.boss) {
      wafRuleBadgeEl.textContent = `${state.boss.wafRuleName.toUpperCase()}: ${state.ruleStatus}`;
      const alertActive = /THROTTLED|BLOCKED|MARKED|CORRELATED/i.test(state.ruleStatus);
      wafRuleBadgeEl.className = `waf-rule-badge${alertActive ? ' alert' : ''}`;
    } else {
      wafRuleBadgeEl.textContent = 'WAF: STANDARD';
      wafRuleBadgeEl.className = 'waf-rule-badge';
    }

    if (state.unlockedArtifacts.length > 0) {
      const latest = state.unlockedArtifacts[state.unlockedArtifacts.length - 1];
      artifactBadgeEl.textContent = `KEY: ${latest}`;
      artifactBadgeEl.classList.add('visible');
    } else {
      artifactBadgeEl.classList.remove('visible');
    }

    if (state.activeArtifactMove) {
      artifactMoveTitleEl.textContent = state.activeArtifactMove.name;
      artifactMoveBtn.classList.add('visible');
    } else {
      artifactMoveBtn.classList.remove('visible');
    }

    battleLogEl.textContent = state.logMessage;

    const portraitSrc = state.boss
      ? (state.isAlert && state.boss.portraitAlertSprite
          ? state.boss.portraitAlertSprite
          : state.boss.portraitSprite)
      : null;

    if (portraitSrc) {
      battlePortraitEl.alt = state.boss.leaderName;
      battlePortraitEl.src = portraitSrc;
      battlePortraitEl.hidden = false;
      battlePortraitEl.style.display = 'block';
      battlePortraitEl.classList.add('visible');
      battlePortraitEl.setAttribute('aria-hidden', 'false');
    } else {
      battlePortraitEl.style.display = 'none';
      battlePortraitEl.hidden = true;
      battlePortraitEl.removeAttribute('src');
      battlePortraitEl.alt = '';
      battlePortraitEl.classList.remove('visible');
      battlePortraitEl.setAttribute('aria-hidden', 'true');
    }

    const showContinue =
      state.phase === 'stageClear' || state.phase === 'captured' || state.phase === 'blocked';
    battleContinueBtn.textContent =
      state.phase === 'stageClear' ? 'NEXT STAGE [SPACE]' : 'RETURN TO HQ [SPACE]';
    battleContinueBtn.classList.toggle('visible', showContinue);

    const canAct = state.phase === 'playerTurn';
    moveButtons.forEach((btn, idx) => {
      btn.disabled = !canAct;
      btn.classList.toggle('selected', idx === state.selectedMoveIndex);
    });
  }

  const battle = new BattleManager({
    sound,
    onStateChange: syncBattleUI,
    onCapture: (vuln, boss, isFinalStage) => {
      vulndex.addCapturedById(vuln.id);
      if (boss && isFinalStage) {
        earnedBadges.add(boss.badgeId);
        updateBadgeCase();
      }
      persistProgress();
    },
    onExit: (outcome, vuln, boss) => {
      if (outcome === 'captured') {
        dialogue.show(
          boss ? `BADGE // ${boss.badgeName.toUpperCase()}` : 'VULNDEX // CAPTURED',
          boss
            ? `Defeated Leader ${boss.leaderName} in ${boss.portalName} and earned the ${boss.badgeName}! (${earnedBadges.size}/4 Badges)`
            : `Logged ${vuln.name} (${vulndex.caughtIds.size}/${vulnerabilities.length} caught). Press [V] to inspect VulnDex.`
        );
      } else if (outcome === 'blocked') {
        dialogue.show(
          'WAF // IP BLOCKED',
          'WAF hit 100% alert and dropped your session! IP rotated — step onto an endpoint or portal to retry.'
        );
      }
      persistProgress();
      canvas.focus({ preventScroll: true });
    },
  });

  preloadOverworldSprites();
  battle.preloadAssets(vulnerabilities, bosses);

  moveButtons.forEach((btn, idx) => {
    btn.addEventListener('mouseenter', () => battle.setSelection(idx));
    btn.addEventListener('click', () => {
      sound.unlock();
      battle.executeMove(idx);
    });
  });
  battleContinueBtn.addEventListener('click', () => {
    sound.unlock();
    if (battle.phase === 'stageClear') {
      battle.advanceToNextStage();
    } else {
      battle.finishBattle();
    }
  });

  function showLockedMessage(gymLike) {
    sound.playBump();
    dialogue.show(
      `LOCKED // GYM ${gymLike.gymNumber}`,
      `GYM ${gymLike.gymNumber} (${gymLike.portalName}) is locked! Earn the ${gymLike.requiredBadgeName} from Leader ${gymLike.requiredLeaderName} first.`
    );
  }

  function triggerGymPortal(gymId) {
    const boss = bossById.get(gymId);
    if (!boss) return;
    if (!isGymUnlocked(boss, earnedBadges)) {
      const portal = getGymPortalAt(player.tileX, player.tileY);
      const reqLeader = portal?.requiredLeaderName || 'previous Gym Leader';
      const reqBadge = portal?.requiredBadgeName || 'previous badge';
      sound.playBump();
      dialogue.show(
        `LOCKED // GYM ${boss.gymNumber}`,
        `GYM ${boss.gymNumber} (${boss.portalName}) is locked! Earn the ${reqBadge} from Leader ${reqLeader} first.`
      );
      return;
    }

    clearInputs();
    dialogue.hide();
    battle.startBossBattle(boss);
  }

  function triggerEndpointEncounter(endpoint) {
    scannedIds.add(endpoint.id);
    updateScanCounter();
    persistProgress();
    clearInputs();
    dialogue.hide();

    const vuln = pickVulnerabilityForEndpoint(endpoint);
    if (vuln) {
      battle.startEncounter(vuln, endpoint);
    } else {
      dialogue.show(
        `SCAN // ${endpoint.name.toUpperCase()}`,
        `Scanning endpoint... [${endpoint.name}] (${endpoint.route})`
      );
    }
  }

  function attemptStep(dir) {
    player.dir = dir;
    const { dx, dy } = DIR_DELTAS[dir];
    const nextCol = player.tileX + dx;
    const nextRow = player.tileY + dy;

    const lockedPortal = getGymPortalAt(nextCol, nextRow);
    if (lockedPortal && !isGymUnlocked(lockedPortal, earnedBadges)) {
      queuedDirs.length = 0;
      player.bumpTimer = BUMP_DURATION_MS;
      player.bumpDir = dir;
      showLockedMessage(lockedPortal);
      return;
    }

    const leader = getGymLeaderAt(nextCol, nextRow);
    if (leader) {
      queuedDirs.length = 0;
      player.bumpTimer = BUMP_DURATION_MS;
      player.bumpDir = dir;
      if (!isGymUnlocked(leader, earnedBadges)) {
        showLockedMessage({
          gymNumber: leader.gymNumber,
          portalName: leader.title,
          requiredBadgeName: leader.requiredBadgeName,
          requiredLeaderName: leader.requiredLeaderName,
        });
      } else {
        sound.playUiBlip();
        const line = leader.quote
          ? `${leader.quote} Press [SPACE] to battle!`
          : `Leader ${leader.name} (${leader.title}) awaits! Press [SPACE] or step on the GYM ${leader.gymNumber} portal.`;
        dialogue.show(
          `GYM ${leader.gymNumber} // ${leader.name.toUpperCase()}`,
          line,
          {
            portrait: leader.portrait || null,
            onConfirm: () => triggerGymPortal(leader.id),
          }
        );
      }
      return;
    }

    if (isSolid(nextCol, nextRow, earnedBadges)) {
      queuedDirs.length = 0;
      player.bumpTimer = BUMP_DURATION_MS;
      player.bumpDir = dir;
      sound.playBump();
      return;
    }

    if (dialogue.visible) {
      dialogue.hide();
    }

    player.bumpTimer = 0;
    player.tileX = nextCol;
    player.tileY = nextRow;
    player.startX = player.pixelX;
    player.startY = player.pixelY;
    player.targetX = nextCol * TILE_SIZE;
    player.targetY = nextRow * TILE_SIZE;
    player.isMoving = true;
    player.moveElapsed = 0;
    sound.playFootstep();
  }

  function onStepFinished() {
    player.isMoving = false;
    player.pixelX = player.targetX;
    player.pixelY = player.targetY;
    persistProgress();

    const portal = getGymPortalAt(player.tileX, player.tileY);
    if (portal) {
      triggerGymPortal(portal.gymId);
      return;
    }

    const endpoint = getEndpointAt(player.tileX, player.tileY);
    if (endpoint) {
      triggerEndpointEncounter(endpoint);
    }
  }

  function handleOverworldAction() {
    if (dialogue.visible) {
      if (dialogue.isTyping) {
        dialogue.finishTyping();
      } else if (dialogue.onConfirm) {
        const confirmAction = dialogue.onConfirm;
        dialogue.hide();
        confirmAction();
      } else {
        dialogue.hide();
      }
      return;
    }

    const { dx, dy } = DIR_DELTAS[player.dir];
    const facingLeader = getGymLeaderAt(player.tileX + dx, player.tileY + dy);
    if (facingLeader) {
      if (!isGymUnlocked(facingLeader, earnedBadges)) {
        showLockedMessage({
          gymNumber: facingLeader.gymNumber,
          portalName: facingLeader.title,
          requiredBadgeName: facingLeader.requiredBadgeName,
          requiredLeaderName: facingLeader.requiredLeaderName,
        });
      } else if (facingLeader.quote) {
        sound.playUiBlip();
        dialogue.show(
          `GYM ${facingLeader.gymNumber} // ${facingLeader.name.toUpperCase()}`,
          `${facingLeader.quote} Press [SPACE] to battle!`,
          {
            portrait: facingLeader.portrait || null,
            onConfirm: () => triggerGymPortal(facingLeader.id),
          }
        );
      } else {
        triggerGymPortal(facingLeader.id);
      }
      return;
    }

    const facingPortal = getGymPortalAt(player.tileX + dx, player.tileY + dy);
    if (facingPortal && !isGymUnlocked(facingPortal, earnedBadges)) {
      showLockedMessage(facingPortal);
      return;
    }

    const standingPortal = getGymPortalAt(player.tileX, player.tileY);
    if (standingPortal) {
      triggerGymPortal(standingPortal.gymId);
      return;
    }

    const standingEndpoint = getEndpointAt(player.tileX, player.tileY);
    if (standingEndpoint) {
      triggerEndpointEncounter(standingEndpoint);
    }
  }

  function handleBattleKey(e) {
    const key = e.key ? e.key.toLowerCase() : '';

    if (key === 'v' || e.code === 'KeyV') {
      if (battle.phase !== 'transition') {
        e.preventDefault();
        if (!e.repeat) vulndex.toggle();
      }
      return;
    }

    const moves = battle.getAvailableMoves();
    if (e.key >= '1' && e.key <= String(moves.length)) {
      e.preventDefault();
      if (!e.repeat) {
        battle.executeMove(Number(e.key) - 1);
      }
      return;
    }

    const dir = resolveDirection(e);
    if (dir) {
      e.preventDefault();
      if (!e.repeat && battle.phase === 'playerTurn') {
        const cur = battle.selectedMoveIndex;
        const hasArtifact = moves.length > 4;
        if (dir === 'left' || dir === 'right') {
          if (cur < 4) battle.setSelection(cur ^ 1);
        } else if (dir === 'down') {
          if (cur < 2) battle.setSelection(cur + 2);
          else if (hasArtifact && cur < 4) battle.setSelection(4);
          else battle.setSelection(cur % 2);
        } else if (dir === 'up') {
          if (cur === 4) battle.setSelection(2);
          else if (cur >= 2) battle.setSelection(cur - 2);
          else battle.setSelection(hasArtifact ? 4 : cur + 2);
        }
      }
      return;
    }

    if (
      e.code === 'Space' ||
      e.code === 'Enter' ||
      key === ' ' ||
      key === 'enter'
    ) {
      e.preventDefault();
      if (!e.repeat) {
        battle.executeMove(battle.selectedMoveIndex);
      }
    }
  }

  function handleKeyDown(e) {
    const key = e.key ? e.key.toLowerCase() : '';

    if (!gameStarted) {
      if (
        e.code === 'Enter' ||
        e.code === 'Space' ||
        key === 'enter' ||
        key === ' '
      ) {
        e.preventDefault();
        if (!e.repeat) beginGame();
      }
      return;
    }

    sound.unlock();

    if (resetConfirmOpen) {
      if (e.code === 'Escape' || key === 'escape') {
        e.preventDefault();
        if (!e.repeat) closeResetConfirm();
      } else if (e.code === 'Enter' || key === 'enter') {
        e.preventDefault();
        if (!e.repeat) performResetSave();
      }
      return;
    }

    if (key === 'm' || e.code === 'KeyM') {
      e.preventDefault();
      if (!e.repeat) toggleAudioMute();
      return;
    }

    if (vulndex.open) {
      if (key === 'v' || e.code === 'KeyV' || e.code === 'Escape' || key === 'escape') {
        e.preventDefault();
        if (!e.repeat) vulndex.close();
        return;
      }
      const dir = resolveDirection(e);
      if (dir === 'up' || dir === 'down') {
        e.preventDefault();
        if (!e.repeat) vulndex.moveSelection(dir === 'up' ? -1 : 1);
      }
      return;
    }

    if (battle.active) {
      handleBattleKey(e);
      return;
    }

    if (key === 'v' || e.code === 'KeyV') {
      e.preventDefault();
      if (!e.repeat) {
        clearInputs();
        vulndex.toggle();
      }
      return;
    }

    const dir = resolveDirection(e);
    if (dir) {
      e.preventDefault();
      if (!heldDirs.includes(dir)) {
        heldDirs.push(dir);
      }
      if (!e.repeat && queuedDirs.length < 2) {
        queuedDirs.push(dir);
      }
      return;
    }

    if (
      e.code === 'Space' ||
      e.code === 'Enter' ||
      e.code === 'Escape' ||
      key === ' ' ||
      key === 'enter' ||
      key === 'escape'
    ) {
      e.preventDefault();
      if (!e.repeat) {
        handleOverworldAction();
      }
    }
  }

  function handleKeyUp(e) {
    const dir = resolveDirection(e);
    if (!dir) return;
    const idx = heldDirs.indexOf(dir);
    if (idx !== -1) {
      heldDirs.splice(idx, 1);
    }
  }

  window.addEventListener('keydown', handleKeyDown, { capture: true });
  window.addEventListener('keyup', handleKeyUp, { capture: true });
  window.addEventListener('blur', clearInputs);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) clearInputs();
  });
  document.addEventListener('pointerdown', (e) => {
    if (!e.target.closest('button')) {
      canvas.focus({ preventScroll: true });
    }
  });
  dialogue.boxEl.addEventListener('click', handleOverworldAction);

  function update(dt) {
    if (!gameStarted || resetConfirmOpen || vulndex.open) {
      return;
    }

    if (battle.active) {
      battle.update(dt);
      return;
    }

    dialogue.update(dt);

    if (player.bumpTimer > 0) {
      player.bumpTimer = Math.max(0, player.bumpTimer - dt);
    }

    if (player.isMoving) {
      player.moveElapsed += dt;
      player.animTimer += dt;
      const t = Math.min(1, player.moveElapsed / MOVE_DURATION_MS);
      player.pixelX = player.startX + (player.targetX - player.startX) * t;
      player.pixelY = player.startY + (player.targetY - player.startY) * t;

      if (t >= 1) {
        onStepFinished();
      }
    }

    if (!player.isMoving && !battle.active) {
      const hasQueued = queuedDirs.length > 0;
      const nextDir = hasQueued
        ? queuedDirs[0]
        : heldDirs.length > 0
          ? heldDirs[heldDirs.length - 1]
          : null;

      if (nextDir && (player.bumpTimer === 0 || nextDir !== player.bumpDir)) {
        if (hasQueued) queuedDirs.shift();
        attemptStep(nextDir);
      } else if (!player.isMoving) {
        player.animTimer = 0;
      }
    }
  }

  function drawOverworld(time) {
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, MAP_COLS * TILE_SIZE, MAP_ROWS * TILE_SIZE);
    renderMap(ctx, time, scannedIds, earnedBadges);
    renderPlayerSprite(ctx, player, DIR_DELTAS, BUMP_DURATION_MS);
  }

  function render(time) {
    if (battle.active) {
      battle.render(ctx, time, () => drawOverworld(time));
      return;
    }
    drawOverworld(time);
  }

  let lastTime = performance.now();
  function loop(now) {
    const dt = Math.max(0, Math.min(50, now - lastTime));
    lastTime = now;
    update(dt);
    render(now);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
}

initGame();
