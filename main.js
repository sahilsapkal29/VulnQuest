import {
  TILE_SIZE,
  MAP_COLS,
  MAP_ROWS,
  PLAYER_SPAWN,
  isSolid,
  getEndpointAt,
  renderMap,
} from './engine/map.js';
import { BattleManager, BATTLE_MOVES } from './engine/battle.js';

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

const SPRITE_PALETTE = Object.freeze({
  K: '#111827',
  C: '#1e293b',
  B: '#38e8ff',
  H: '#334155',
  L: '#475569',
  S: '#f3c6a5',
  D: '#d69e78',
  G: '#38f297',
  W: '#e2e8f0',
  R: '#ef4444',
});

const DOWN_BASE = [
  '.....KKKKKK.....',
  '....KCCCCCCK....',
  '...KCCCCCCCCK...',
  '...KBBBBBBBBK...',
  '...KSSSSSSSSK...',
  '...KSBBSSBBKS...',
  '....KSDDDDSK....',
  '...KKHHHHHHKK...',
  '..KHHHWHHWHHHK..',
  '..KSHHHGGHHHSK..',
  '..KKHHHHHHHHKK..',
  '....KCCCCCCK....',
  '....KCCKKCCK....',
];

const UP_BASE = [
  '.....KKKKKK.....',
  '....KCCCCCCK....',
  '...KCCCCCCCCK...',
  '...KCCCCCCCCK...',
  '...KCCBBBBCCK...',
  '...KCCCCCCCCK...',
  '....KCCCCCCK....',
  '...KKLLLLLLKK...',
  '..KHLLLLLLLLHK..',
  '..KHLLGLLLLLHK..',
  '..KKLLLLLLLLKK..',
  '....KCCCCCCK....',
  '....KCCKKCCK....',
];

const LEFT_BASE = [
  '.....KKKKKK.....',
  '....KCCCCCCK....',
  '..KKCCCCCCCCK...',
  '.KBBBBCCCCCCK...',
  '...KSSSSSSCCK...',
  '...KBBSSSSCCK...',
  '....KSDDDDSK....',
  '....KHHHHLLKK...',
  '...KHHHHHLLLGK..',
  '...KSHHHHLLLK...',
  '....KHHHHLLKK...',
  '....KCCCCCCK....',
];

const SPRITE_GRIDS = {
  down: {
    idle: [...DOWN_BASE, '....KCC..CCK....', '....KWW..WWK....', '....KRR..RRK....'],
    walkA: [...DOWN_BASE, '....KWW..CCK....', '....KRR..WWK....', '.........RRK....'],
    walkB: [...DOWN_BASE, '....KCC..WWK....', '....KWW..RRK....', '....KRR.........'],
  },
  up: {
    idle: [...UP_BASE, '....KCC..CCK....', '....KWW..WWK....', '....KRR..RRK....'],
    walkA: [...UP_BASE, '....KWW..CCK....', '....KRR..WWK....', '.........RRK....'],
    walkB: [...UP_BASE, '....KCC..WWK....', '....KWW..RRK....', '....KRR.........'],
  },
  left: {
    idle: [...LEFT_BASE, '.....KCCCCK.....', '.....KCCCCK.....', '....KWWWWK......', '....KRRRRK......'],
    walkA: [...LEFT_BASE, '....KCCKKCCK....', '...KCC....CCK...', '..KWWK....KWWK..', '..KRRK....KRRK..'],
    walkB: [...LEFT_BASE, '.....KCCCCK.....', '.....KCCCK......', '....KWWWWK......', '....KRRRRK......'],
  },
};

SPRITE_GRIDS.right = {
  idle: SPRITE_GRIDS.left.idle.map((row) => row.split('').reverse().join('')),
  walkA: SPRITE_GRIDS.left.walkA.map((row) => row.split('').reverse().join('')),
  walkB: SPRITE_GRIDS.left.walkB.map((row) => row.split('').reverse().join('')),
};

function buildSpriteCanvas(rows) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < rows.length; y += 1) {
    const line = rows[y];
    for (let x = 0; x < line.length; x += 1) {
      const ch = line[x];
      const color = SPRITE_PALETTE[ch];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * 2, y * 2, 2, 2);
    }
  }
  return canvas;
}

function buildPlayerSprites() {
  const sprites = {};
  for (const [dir, frames] of Object.entries(SPRITE_GRIDS)) {
    sprites[dir] = {
      idle: buildSpriteCanvas(frames.idle),
      walkA: buildSpriteCanvas(frames.walkA),
      walkB: buildSpriteCanvas(frames.walkB),
    };
  }
  return sprites;
}

/**
 * Manages the Pokémon FireRed-style bottom overworld GBA dialogue box.
 */
class DialogueController {
  constructor() {
    this.boxEl = document.getElementById('dialogue-box');
    this.tagEl = document.getElementById('dialogue-tag');
    this.textEl = document.getElementById('dialogue-text');
    this.cursorEl = document.getElementById('dialogue-cursor');

    this.visible = false;
    this.fullText = '';
    this.charIndex = 0;
    this.elapsed = 0;
    this.isTyping = false;
  }

  show(tag, text) {
    this.visible = true;
    this.fullText = text;
    this.charIndex = 0;
    this.elapsed = 0;
    this.isTyping = true;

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

/**
 * Manages the VulnDex Pokédex-style modal and captured vulnerability registry.
 */
class VulnDexController {
  constructor(vulnerabilities) {
    this.vulnerabilities = vulnerabilities;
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

  addCaptured(vuln) {
    this.caughtIds.add(vuln.id);
    const idx = this.vulnerabilities.findIndex((item) => item.id === vuln.id);
    if (idx !== -1) {
      this.selectedIndex = idx;
    }
    this.updateCounters();
    if (this.open) {
      this.render();
    }
  }

  updateCounters() {
    const total = this.vulnerabilities.length;
    const caught = this.caughtIds.size;
    this.hudBtnEl.textContent = `VULNDEX: ${caught}/${total} [V]`;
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
    this.open = true;
    this.modalEl.classList.add('visible');
    this.modalEl.setAttribute('aria-hidden', 'false');
    this.render();
  }

  close() {
    this.open = false;
    this.modalEl.classList.remove('visible');
    this.modalEl.setAttribute('aria-hidden', 'true');
  }

  moveSelection(delta) {
    if (!this.open || this.vulnerabilities.length === 0) return;
    const len = this.vulnerabilities.length;
    this.selectedIndex = (this.selectedIndex + delta + len) % len;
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

async function loadVulnerabilities() {
  const response = await fetch('./data/vulnerabilities.json');
  if (!response.ok) {
    throw new Error(`Failed to load vulnerabilities.json (${response.status})`);
  }
  return response.json();
}

async function initGame() {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const hudBarEl = document.getElementById('hud-bar');
  const scanCounterEl = document.getElementById('scan-counter');

  // Battle UI DOM refs
  const battleUiEl = document.getElementById('battle-ui');
  const enemyNameEl = document.getElementById('enemy-name');
  const enemySeverityEl = document.getElementById('enemy-severity');
  const enemyCategoryEl = document.getElementById('enemy-category');
  const verifBarEl = document.getElementById('verification-bar');
  const verifValEl = document.getElementById('verification-value');
  const wafBarEl = document.getElementById('waf-bar');
  const wafValEl = document.getElementById('waf-value');
  const captureOddsEl = document.getElementById('capture-odds');
  const battleLogEl = document.getElementById('battle-log');
  const battleContinueBtn = document.getElementById('battle-continue-btn');
  const moveButtons = Array.from(document.querySelectorAll('#battle-moves .move-btn'));

  let vulnerabilities = [];
  try {
    vulnerabilities = await loadVulnerabilities();
  } catch (err) {
    console.error(err);
  }

  const dialogue = new DialogueController();
  const vulndex = new VulnDexController(vulnerabilities);
  const playerSprites = buildPlayerSprites();

  const scannedIds = new Set();
  const heldDirs = [];
  const queuedDirs = [];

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
    moving: false,
    moveElapsed: 0,
    stepToggle: false,
    bumpTimer: 0,
    bumpDir: PLAYER_SPAWN.dir,
  };

  function clearInputs() {
    heldDirs.length = 0;
    queuedDirs.length = 0;
  }

  function updateScanCounter() {
    scanCounterEl.textContent = `ENDPOINTS: ${scannedIds.size}/3`;
  }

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
    hudBarEl.classList.toggle('hidden', state.active);

    if (!showOverlay || !state.vuln) return;

    enemyNameEl.textContent = state.vuln.name;
    enemyCategoryEl.textContent = `${state.vuln.owaspCategory} • ${state.endpoint.route}`;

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
    battleLogEl.textContent = state.logMessage;

    const ended = state.phase === 'captured' || state.phase === 'blocked';
    battleContinueBtn.classList.toggle('visible', ended);

    const canAct = state.phase === 'playerTurn';
    moveButtons.forEach((btn, idx) => {
      btn.disabled = !canAct;
      btn.classList.toggle('selected', idx === state.selectedMoveIndex);
    });
  }

  const battle = new BattleManager({
    onStateChange: syncBattleUI,
    onCapture: (vuln) => {
      vulndex.addCaptured(vuln);
    },
    onExit: (outcome, vuln) => {
      if (outcome === 'captured') {
        dialogue.show(
          'VULNDEX // CAPTURED',
          `Logged ${vuln.name} (${vulndex.caughtIds.size}/${vulnerabilities.length} caught). Press [V] to inspect VulnDex.`
        );
      } else if (outcome === 'blocked') {
        dialogue.show(
          'WAF // IP BLOCKED',
          'WAF hit 100% alert and dropped your session! IP rotated — step onto an endpoint to retry.'
        );
      }
      canvas.focus({ preventScroll: true });
    },
  });

  moveButtons.forEach((btn, idx) => {
    btn.addEventListener('mouseenter', () => battle.setSelection(idx));
    btn.addEventListener('click', () => battle.executeMove(idx));
  });
  battleContinueBtn.addEventListener('click', () => battle.finishBattle());

  function triggerEndpointEncounter(endpoint) {
    scannedIds.add(endpoint.id);
    updateScanCounter();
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

    if (isSolid(nextCol, nextRow)) {
      queuedDirs.length = 0;
      player.bumpTimer = BUMP_DURATION_MS;
      player.bumpDir = dir;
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
    player.moving = true;
    player.moveElapsed = 0;
    player.stepToggle = !player.stepToggle;
  }

  function onStepFinished() {
    player.moving = false;
    player.pixelX = player.targetX;
    player.pixelY = player.targetY;

    const endpoint = getEndpointAt(player.tileX, player.tileY);
    if (endpoint) {
      triggerEndpointEncounter(endpoint);
    }
  }

  function handleOverworldAction() {
    if (dialogue.visible) {
      if (dialogue.isTyping) {
        dialogue.finishTyping();
      } else {
        dialogue.hide();
      }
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

    if (e.key >= '1' && e.key <= String(BATTLE_MOVES.length)) {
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
        if (dir === 'left' || dir === 'right') {
          battle.setSelection(battle.selectedMoveIndex ^ 1);
        } else {
          battle.setSelection(battle.selectedMoveIndex ^ 2);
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

    // VulnDex open takes priority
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

    // Battle mode routing
    if (battle.active) {
      handleBattleKey(e);
      return;
    }

    // Overworld VulnDex toggle
    if (key === 'v' || e.code === 'KeyV') {
      e.preventDefault();
      if (!e.repeat) {
        clearInputs();
        vulndex.toggle();
      }
      return;
    }

    // Overworld movement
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
  canvas.focus({ preventScroll: true });

  dialogue.show(
    'SYS // STARTUP HQ',
    'Step onto any glowing endpoint to battle OWASP bugs! Press [V] anytime to open your VulnDex.'
  );
  updateScanCounter();

  function update(dt) {
    if (vulndex.open) {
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

    if (player.moving) {
      player.moveElapsed += dt;
      const t = Math.min(1, player.moveElapsed / MOVE_DURATION_MS);
      player.pixelX = player.startX + (player.targetX - player.startX) * t;
      player.pixelY = player.startY + (player.targetY - player.startY) * t;

      if (t >= 1) {
        onStepFinished();
      }
    }

    if (!player.moving && !battle.active) {
      const hasQueued = queuedDirs.length > 0;
      const nextDir = hasQueued
        ? queuedDirs[0]
        : heldDirs.length > 0
          ? heldDirs[heldDirs.length - 1]
          : null;

      if (nextDir && (player.bumpTimer === 0 || nextDir !== player.bumpDir)) {
        if (hasQueued) queuedDirs.shift();
        attemptStep(nextDir);
      }
    }
  }

  function renderPlayer(time) {
    let frame = 'idle';
    let bobY = 0;
    let bumpOffsetX = 0;
    let bumpOffsetY = 0;

    if (player.moving) {
      const progress = player.moveElapsed / MOVE_DURATION_MS;
      const stride = progress < 0.55;
      frame = stride ? (player.stepToggle ? 'walkA' : 'walkB') : 'idle';
      bobY = stride ? -2 : 0;
    } else if (player.bumpTimer > 0) {
      const bumpPhase = Math.sin((player.bumpTimer / BUMP_DURATION_MS) * Math.PI);
      const { dx, dy } = DIR_DELTAS[player.bumpDir];
      bumpOffsetX = Math.round(dx * bumpPhase * 2);
      bumpOffsetY = Math.round(dy * bumpPhase * 2);
      frame = Math.floor(time / 90) % 2 === 0 ? 'walkA' : 'walkB';
    }

    const drawX = Math.round(player.pixelX) + bumpOffsetX;
    const drawY = Math.round(player.pixelY) + bumpOffsetY + bobY;

    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.fillRect(Math.round(player.pixelX) + 8, Math.round(player.pixelY) + 27, 16, 4);

    const sprite = playerSprites[player.dir][frame];
    ctx.drawImage(sprite, drawX, drawY);
  }

  function drawOverworld(time) {
    ctx.clearRect(0, 0, MAP_COLS * TILE_SIZE, MAP_ROWS * TILE_SIZE);
    renderMap(ctx, time, scannedIds);
    renderPlayer(time);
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
