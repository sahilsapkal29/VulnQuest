/**
 * Turn-based VAPT Battle Engine & GBA sprite renderer for VulnQuest.
 * Supports single-stage endpoint encounters and 3-stage Gym Leader boss fights
 * with artifact unlocks and per-Gym wafRule mechanics.
 */

export const BATTLE_MOVES = Object.freeze([
  { name: 'Recon Scan', role: 'PASSIVE / HEADERS' },
  { name: 'Burp Intercept', role: 'PROXY / TAMPER' },
  { name: 'Fuzz Payload', role: 'EXPLOIT / PROBE' },
  { name: 'Throw PoC Ball', role: 'CAPTURE BUG' },
]);

const TRANSITION_MS = 720;
const ATTACK_ANIM_MS = 480;
const BALL_THROW_MS = 1050;
const STAGE_CLEAR_MS = 1400;

const PLAYER_SPRITE_SRC = './assets/sprites/player_pentester.png?v=2';

const ARENA_THEMES = Object.freeze({
  ecommerce: {
    bands: ['#140b24', '#1c1033', '#251544'],
    grid: 'rgba(192, 132, 252, 0.1)',
    panel: 'rgba(139, 92, 246, 0.14)',
    panelEdge: 'rgba(192, 132, 252, 0.22)',
    rack: 'rgba(168, 85, 247, 0.11)',
    floor: '#1c1430',
    floorTrim: '#a855f7',
    enemyPlatform: '#311f54',
    leaderPlatform: '#2d1c4d',
    motifColor: 'rgba(216, 180, 254, 0.2)',
    motif: 'cart',
  },
  fintech: {
    bands: ['#161006', '#211808', '#2d210b'],
    grid: 'rgba(250, 204, 21, 0.1)',
    panel: 'rgba(234, 179, 8, 0.12)',
    panelEdge: 'rgba(250, 204, 21, 0.24)',
    rack: 'rgba(202, 138, 4, 0.11)',
    floor: '#1c160b',
    floorTrim: '#eab308',
    enemyPlatform: '#42300e',
    leaderPlatform: '#36270b',
    motifColor: 'rgba(253, 224, 71, 0.24)',
    motif: 'ledger',
  },
  cloud: {
    bands: ['#06151d', '#0b222e', '#103142'],
    grid: 'rgba(34, 211, 238, 0.1)',
    panel: 'rgba(6, 182, 212, 0.13)',
    panelEdge: 'rgba(34, 211, 238, 0.24)',
    rack: 'rgba(8, 145, 178, 0.13)',
    floor: '#0c1f29',
    floorTrim: '#06b6d4',
    enemyPlatform: '#123b4d',
    leaderPlatform: '#0f3040',
    motifColor: 'rgba(103, 232, 249, 0.24)',
    motif: 'cloud',
  },
  directory: {
    bands: ['#1a070c', '#260b13', '#360f1a'],
    grid: 'rgba(239, 68, 68, 0.11)',
    panel: 'rgba(220, 38, 38, 0.13)',
    panelEdge: 'rgba(248, 113, 113, 0.24)',
    rack: 'rgba(185, 28, 28, 0.13)',
    floor: '#200b11',
    floorTrim: '#ef4444',
    enemyPlatform: '#471522',
    leaderPlatform: '#38101b',
    motifColor: 'rgba(252, 165, 165, 0.22)',
    motif: 'directory',
  },
  default: {
    bands: ['#11192b', '#17233b', '#1e2f4f'],
    grid: 'rgba(56, 232, 255, 0.08)',
    panel: null,
    panelEdge: null,
    rack: null,
    floor: '#24314a',
    floorTrim: '#334669',
    enemyPlatform: '#2d3f60',
    leaderPlatform: '#263450',
    motifColor: null,
    motif: null,
  },
});

function resolveArenaTheme(boss) {
  if (!boss) return ARENA_THEMES.default;
  if (boss.theme && ARENA_THEMES[boss.theme]) {
    return ARENA_THEMES[boss.theme];
  }
  const byGymId = {
    'gym-1': ARENA_THEMES.ecommerce,
    'gym-2': ARENA_THEMES.fintech,
    'gym-3': ARENA_THEMES.cloud,
    'gym-4': ARENA_THEMES.directory,
  };
  return byGymId[boss.id] || ARENA_THEMES.default;
}

const POC_BALL_PALETTE = Object.freeze({
  K: '#0f172a',
  W: '#f8fafc',
  C: '#38e8ff',
  R: '#ff5e7e',
  M: '#94a3b8',
});

const POC_BALL_GRID = [
  '....KKKKKKKK....',
  '..KKRRRRRRRRKK..',
  '.KRRRRWWWRRRRRK.',
  '.KRRRRRRRRRRRRK.',
  'KRRRRRRRRRRRRRRK',
  'KRRRRKKKKKKRRRRK',
  'KKKKKKWWWWKKKKKK',
  'KKKKKWCCCCWKKKKK',
  'KKKKKKWWWWKKKKKK',
  'KWWWWKKKKKKWWWWK',
  'KWWWWWWWWWWWWWWK',
  '.KWWWWWWWWWWWWK.',
  '.KWWMMMMMMMMWWK.',
  '..KKWWWWWWWWKK..',
  '....KKKKKKKK....',
  '................',
];

function buildBallSprite() {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = 16 * scale;
  canvas.height = 16 * scale;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < POC_BALL_GRID.length; y += 1) {
    const row = POC_BALL_GRID[y];
    for (let x = 0; x < row.length; x += 1) {
      const color = POC_BALL_PALETTE[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(x * scale, y * scale, scale, scale);
    }
  }
  return canvas;
}

export class BattleManager {
  constructor({ onStateChange, onCapture, onExit, sound = null }) {
    this.onStateChange = onStateChange;
    this.onCapture = onCapture;
    this.onExit = onExit;
    this.sound = sound;

    this.active = false;
    // 'transition' | 'playerTurn' | 'attackAnim' | 'ballAnim' | 'stageClear' | 'captured' | 'blocked'
    this.phase = 'idle';
    this.phaseElapsed = 0;

    this.boss = null;
    this.stageIndex = 0;
    this.vuln = null;
    this.endpoint = null;

    this.verification = 100;
    this.wafAlert = 0;
    this.logMessage = '';
    this.selectedMoveIndex = 0;

    this.unlockedArtifacts = [];
    this.activeArtifactMove = null; // { name, role }

    // Per-Gym wafRule runtime state
    this.lastOffensiveMove = null;
    this.flaggedMove = null;
    this.telemetryMarked = false;
    this.ruleStatus = 'NOMINAL';

    this.lastMoveEffect = 'neutral';
    this.commandTimer = 0;
    this.ballResult = { success: false, shakes: 2 };

    this.imageCache = new Map();
    this.ballSprite = null;
  }

  getSprite(src) {
    if (!src) return null;
    let img = this.imageCache.get(src);
    if (!img) {
      img = new Image();
      img.src = src;
      this.imageCache.set(src, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  preloadAssets(vulnerabilities = [], bosses = []) {
    if (!this.ballSprite) {
      this.ballSprite = buildBallSprite();
    }
    this.getSprite(PLAYER_SPRITE_SRC);
    for (const v of vulnerabilities) {
      if (v.monsterSprite) this.getSprite(v.monsterSprite);
    }
    for (const boss of bosses) {
      this.getSprite(boss.leaderSprite);
      if (boss.leaderCommandSprite) this.getSprite(boss.leaderCommandSprite);
      if (boss.portraitSprite) this.getSprite(boss.portraitSprite);
      if (boss.portraitAlertSprite) this.getSprite(boss.portraitAlertSprite);
      this.getSprite(boss.badgeSprite);
      for (const stage of boss.stages || []) {
        if (stage.monsterSprite) this.getSprite(stage.monsterSprite);
      }
    }
  }

  resetWafRuleCounters() {
    this.lastOffensiveMove = null;
    this.flaggedMove = null;
    this.telemetryMarked = false;
    if (!this.boss) {
      this.ruleStatus = '';
    } else if (this.boss.wafRule === 'rate_limit') {
      this.ruleStatus = 'SHIELD READY';
    } else if (this.boss.wafRule === 'signature_guard') {
      this.ruleStatus = 'WATCHING';
    } else if (this.boss.wafRule === 'telemetry_mark') {
      this.ruleStatus = 'STEALTH';
    } else {
      this.ruleStatus = 'LOGGING';
    }
  }

  startEncounter(vuln, endpoint) {
    if (!this.ballSprite) {
      this.ballSprite = buildBallSprite();
    }
    this.getSprite(PLAYER_SPRITE_SRC);
    if (vuln.monsterSprite) this.getSprite(vuln.monsterSprite);

    this.active = true;
    this.phase = 'transition';
    this.phaseElapsed = 0;
    this.boss = null;
    this.stageIndex = 0;
    this.vuln = vuln;
    this.endpoint = endpoint;
    this.verification = 100;
    this.wafAlert = 0;
    this.selectedMoveIndex = 0;
    this.unlockedArtifacts = [];
    this.activeArtifactMove = null;
    this.lastMoveEffect = 'neutral';
    this.commandTimer = 0;
    this.resetWafRuleCounters();
    this.logMessage = `A wild ${vuln.name} appeared at ${endpoint.name}!`;
    this.sound?.playEncounter();
    this.notify();
  }

  startBossBattle(boss) {
    if (!this.ballSprite) {
      this.ballSprite = buildBallSprite();
    }
    this.getSprite(PLAYER_SPRITE_SRC);
    this.getSprite(boss.leaderSprite);
    if (boss.leaderCommandSprite) this.getSprite(boss.leaderCommandSprite);
    this.getSprite(boss.badgeSprite);
    for (const stage of boss.stages) {
      if (stage.monsterSprite) this.getSprite(stage.monsterSprite);
    }

    this.active = true;
    this.phase = 'transition';
    this.phaseElapsed = 0;
    this.boss = boss;
    this.stageIndex = 0;
    this.vuln = boss.stages[0];
    this.endpoint = { name: boss.portalName, route: `GYM ${boss.gymNumber}` };
    this.verification = 100;
    this.wafAlert = 0;
    this.selectedMoveIndex = 0;
    this.unlockedArtifacts = [];
    this.activeArtifactMove = null;
    this.lastMoveEffect = 'neutral';
    this.commandTimer = 0;
    this.resetWafRuleCounters();
    this.logMessage = `Leader ${boss.leaderName} challenges you in ${boss.portalName}! Stage 1/${boss.stages.length}: ${this.vuln.name}!`;
    this.sound?.playEncounter();
    this.notify();
  }

  getAvailableMoves() {
    if (this.activeArtifactMove) {
      return [...BATTLE_MOVES, this.activeArtifactMove];
    }
    return [...BATTLE_MOVES];
  }

  notify() {
    this.onStateChange({
      active: this.active,
      phase: this.phase,
      boss: this.boss,
      stageIndex: this.stageIndex,
      totalStages: this.boss ? this.boss.stages.length : 1,
      vuln: this.vuln,
      endpoint: this.endpoint,
      verification: this.verification,
      wafAlert: this.wafAlert,
      logMessage: this.logMessage,
      selectedMoveIndex: this.selectedMoveIndex,
      captureOdds: this.getCaptureChance(),
      unlockedArtifacts: [...this.unlockedArtifacts],
      activeArtifactMove: this.activeArtifactMove,
      ruleStatus: this.ruleStatus,
      isAlert:
        this.lastMoveEffect === 'noisy' ||
        this.phase === 'blocked' ||
        /THROTTLED|BLOCKED|MARKED|CORRELATED|FLAGGED/i.test(this.ruleStatus),
    });
  }

  getCaptureChance() {
    if (this.verification <= 0) return 1;
    return Math.min(0.95, Math.max(0.15, 0.15 + ((100 - this.verification) / 100) * 0.8));
  }

  setSelection(index) {
    if (this.phase !== 'playerTurn') return;
    const moves = this.getAvailableMoves();
    if (index >= 0 && index < moves.length) {
      this.selectedMoveIndex = index;
      this.notify();
    }
  }

  applyOffensiveMove(move, isArtifactMove) {
    const moveName = move.name;
    const isWeak = this.vuln.weakMoves.includes(moveName);
    const isNoisy = this.vuln.noisyMoves.includes(moveName);

    let damage = 22;
    let wafDelta = 15;
    let effectType = 'neutral';
    let message = `Used ${moveName}! Probed target surface. Verification -22% (+15% WAF).`;

    if (isArtifactMove && isWeak) {
      damage = 50;
      wafDelta = 5;
      effectType = 'weak';
      message = `Used ${moveName} [Artifact]! Super Effective! Verification -50% (+5% WAF).`;
    } else if (isWeak) {
      damage = 40;
      wafDelta = 10;
      effectType = 'weak';
      message = `Used ${moveName}! Super Effective! Verification -40% (+10% WAF).`;
    } else if (isNoisy) {
      damage = 10;
      wafDelta = 35;
      effectType = 'noisy';
      message = `Used ${moveName}! WAF detected anomalous traffic! (+35% WAF Alert, -10% Verif.)`;
    }

    // Apply per-Gym wafRule mechanics
    if (this.boss) {
      const rule = this.boss.wafRule;

      if (rule === 'rate_limit') {
        if (this.lastOffensiveMove === moveName) {
          damage = Math.max(5, Math.round(damage * 0.5));
          wafDelta += 18;
          effectType = 'noisy';
          this.commandTimer = 1100;
          this.ruleStatus = 'THROTTLED!';
          message = `Rate-Limit Shield triggered! Repeated ${moveName} halved (-${damage}% Verif., +${wafDelta}% WAF)!`;
        } else {
          this.lastOffensiveMove = moveName;
          this.ruleStatus = `CHAIN: ${moveName.toUpperCase()}`;
        }
      } else if (rule === 'signature_guard') {
        if (this.flaggedMove === moveName) {
          damage = 0;
          wafDelta += 25;
          effectType = 'noisy';
          this.commandTimer = 1100;
          this.ruleStatus = `BLOCKED: ${moveName.toUpperCase()}`;
          message = `Signature Guard blocked flagged ${moveName}! (0% Verif., +${wafDelta}% WAF). Switch tactics!`;
        } else if (moveName === 'Burp Intercept' || isArtifactMove) {
          this.flaggedMove = null;
          this.ruleStatus = 'BYPASSED';
        } else if (isNoisy || moveName === 'Fuzz Payload') {
          this.flaggedMove = moveName;
          this.commandTimer = 900;
          this.ruleStatus = `FLAGGED: ${moveName.toUpperCase()}`;
        }
      } else if (rule === 'telemetry_mark') {
        if (moveName === 'Burp Intercept' || isArtifactMove) {
          this.telemetryMarked = false;
          this.ruleStatus = 'STEALTH';
        } else if (isNoisy) {
          this.telemetryMarked = true;
          this.commandTimer = 1100;
          this.ruleStatus = 'MARKED!';
        }
        if (this.telemetryMarked) {
          wafDelta += 8;
          this.commandTimer = Math.max(this.commandTimer, 950);
          message = `${message} GuardDuty Watchtower leaked +8% telemetry!`;
        }
      } else if (rule === 'persistent_siem') {
        if (effectType === 'noisy') {
          this.commandTimer = 1100;
        }
        this.ruleStatus = `SIEM ${Math.min(100, this.wafAlert + wafDelta)}%`;
      }
    }

    this.verification = Math.max(0, this.verification - damage);
    this.wafAlert = Math.min(100, this.wafAlert + wafDelta);
    this.lastMoveEffect = effectType;
    this.logMessage = message;
    this.phase = 'attackAnim';
    this.phaseElapsed = 0;

    if (effectType === 'weak') {
      this.sound?.playSuperEffective();
    } else if (effectType === 'noisy') {
      this.sound?.playWafWarning();
    } else {
      this.sound?.playNormalHit();
    }

    this.notify();
  }

  executeMove(index = this.selectedMoveIndex) {
    if (!this.active) return;

    if (this.phase === 'stageClear') {
      this.advanceToNextStage();
      return;
    }

    if (this.phase === 'captured' || this.phase === 'blocked') {
      this.finishBattle();
      return;
    }

    if (this.phase !== 'playerTurn') return;

    const moves = this.getAvailableMoves();
    const move = moves[index];
    if (!move) return;
    this.selectedMoveIndex = index;

    if (move.name === 'Throw PoC Ball') {
      // Throwing PoC Ball breaks consecutive Rate-Limit attack streak
      if (this.boss?.wafRule === 'rate_limit') {
        this.lastOffensiveMove = null;
        this.ruleStatus = 'SHIELD READY';
      }

      const chance = this.getCaptureChance();
      const caught = Math.random() <= chance;
      this.ballResult = {
        success: caught,
        shakes: caught ? 3 : 2,
      };
      this.phase = 'ballAnim';
      this.phaseElapsed = 0;
      this.logMessage = `Threw PoC Ball at ${this.vuln.name}!`;
      this.sound?.playBallThrow();
      this.notify();
      return;
    }

    this.applyOffensiveMove(move, index === 4);
  }

  advanceToNextStage() {
    if (!this.boss || this.stageIndex >= this.boss.stages.length - 1) return;

    this.stageIndex += 1;
    this.vuln = this.boss.stages[this.stageIndex];
    this.verification = 100;
    this.selectedMoveIndex = this.activeArtifactMove ? 4 : 0;

    if (this.boss.wafRule === 'persistent_siem') {
      this.wafAlert = Math.min(95, this.wafAlert + 5);
      this.commandTimer = 1100;
      this.ruleStatus = 'CORRELATED (+5%)';
    } else {
      this.wafAlert = Math.max(0, this.wafAlert - 20);
      this.resetWafRuleCounters();
    }

    if (this.wafAlert >= 100) {
      this.phase = 'blocked';
      this.phaseElapsed = 0;
      this.logMessage = 'Persistent SIEM tripped 100% WAF on escalation! IP blocked!';
      this.notify();
      return;
    }

    this.phase = 'playerTurn';
    this.phaseElapsed = 0;
    if (this.stageIndex === this.boss.stages.length - 1 && this.boss.leaderCommandSprite) {
      this.commandTimer = 1000;
    }
    this.logMessage = `Stage ${this.stageIndex + 1}/${this.boss.stages.length}: ${this.vuln.name} deployed!${
      this.activeArtifactMove ? ` Use [${this.activeArtifactMove.name}]!` : ''
    }`;
    this.notify();
  }

  finishBattle() {
    const outcome = this.phase;
    const vuln = this.vuln;
    const boss = this.boss;
    this.active = false;
    this.phase = 'idle';
    this.notify();
    this.onExit(outcome, vuln, boss);
  }

  update(dt) {
    if (!this.active) return;
    this.phaseElapsed += dt;
    if (this.commandTimer > 0) {
      this.commandTimer = Math.max(0, this.commandTimer - dt);
    }

    if (this.phase === 'transition' && this.phaseElapsed >= TRANSITION_MS) {
      this.phase = 'playerTurn';
      this.phaseElapsed = 0;
      if (this.boss?.leaderCommandSprite) {
        this.commandTimer = 950;
      }
      this.notify();
      return;
    }

    if (this.phase === 'attackAnim' && this.phaseElapsed >= ATTACK_ANIM_MS) {
      if (this.wafAlert >= 100) {
        this.phase = 'blocked';
        this.phaseElapsed = 0;
        this.logMessage = 'WAF Alert reached 100%! Your IP is blocked — battle ended!';
        this.notify();
        return;
      }

      if (this.verification === 0) {
        this.logMessage = `${this.logMessage} Target 100% verified — Throw PoC Ball!`;
      }
      this.phase = 'playerTurn';
      this.phaseElapsed = 0;
      this.notify();
      return;
    }

    if (this.phase === 'ballAnim' && this.phaseElapsed >= BALL_THROW_MS) {
      if (this.ballResult.success) {
        const hasMoreStages = this.boss && this.stageIndex < this.boss.stages.length - 1;
        this.onCapture(this.vuln, this.boss, !hasMoreStages);

        if (hasMoreStages) {
          const dropped = this.vuln.dropsArtifact;
          const unlocked = this.vuln.unlocksMove;
          if (dropped) {
            this.unlockedArtifacts.push(dropped);
          }
          if (unlocked) {
            this.activeArtifactMove = {
              name: unlocked,
              role: this.vuln.unlocksMoveDesc || 'ARTIFACT EXPLOIT',
            };
          }

          const nextStage = this.boss.stages[this.stageIndex + 1];
          this.phase = 'stageClear';
          this.phaseElapsed = 0;
          this.logMessage = `Captured ${this.vuln.name}! Unlocked [${dropped}] -> [${unlocked}] for ${nextStage.name}!`;
          this.sound?.playCaptureChime();
          this.notify();
        } else {
          this.phase = 'captured';
          this.phaseElapsed = 0;
          this.logMessage = this.boss
            ? `Gotcha! Captured ${this.vuln.name} & defeated Leader ${this.boss.leaderName} for the ${this.boss.badgeName}!`
            : `Gotcha! ${this.vuln.name} was captured and added to VulnDex!`;
          if (this.boss) {
            this.sound?.playVictoryFanfare();
          } else {
            this.sound?.playCaptureChime();
          }
          this.notify();
        }
      } else {
        let escapePenalty = 20;
        if (this.boss?.wafRule === 'telemetry_mark' && this.telemetryMarked) {
          escapePenalty += 8;
        }
        this.wafAlert = Math.min(100, this.wafAlert + escapePenalty);
        this.sound?.playWafWarning();
        if (this.wafAlert >= 100) {
          this.phase = 'blocked';
          this.phaseElapsed = 0;
          this.logMessage = `${this.vuln.name} broke free and triggered WAF 100%! IP blocked!`;
          this.notify();
        } else {
          this.phase = 'playerTurn';
          this.phaseElapsed = 0;
          this.logMessage = `Oh no! ${this.vuln.name} evaded the PoC Ball! (+${escapePenalty}% WAF Alert)`;
          this.notify();
        }
      }
      return;
    }

    if (this.phase === 'stageClear' && this.phaseElapsed >= STAGE_CLEAR_MS) {
      this.advanceToNextStage();
    }
  }

  renderTransition(ctx, overworldDrawFn) {
    ctx.imageSmoothingEnabled = false;
    overworldDrawFn();
    const t = this.phaseElapsed;

    if (t < 360) {
      const step = Math.floor(t / 60);
      if (step % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
        ctx.fillRect(0, 0, 640, 480);
      } else {
        ctx.fillStyle = 'rgba(10, 14, 24, 0.48)';
        ctx.fillRect(0, 0, 640, 480);
      }
    } else {
      const progress = Math.min(1, (t - 360) / 360);
      const bandHeight = 32;
      ctx.fillStyle = '#090d16';
      for (let i = 0; i < 480 / bandHeight; i += 1) {
        const y = i * bandHeight;
        const w = Math.round(640 * progress);
        if (i % 2 === 0) {
          ctx.fillRect(0, y, w, bandHeight);
        } else {
          ctx.fillRect(640 - w, y, w, bandHeight);
        }
      }
    }
  }

  renderArenaMotif(ctx, theme) {
    if (!theme.motif) return;
    ctx.fillStyle = theme.panel;
    ctx.fillRect(226, 72, 188, 128);
    ctx.fillStyle = theme.panelEdge;
    ctx.fillRect(230, 76, 180, 4);
    ctx.fillRect(230, 194, 180, 4);

    ctx.fillStyle = theme.rack;
    ctx.fillRect(36, 122, 120, 118);
    ctx.fillRect(484, 118, 128, 122);

    ctx.fillStyle = theme.motifColor;
    if (theme.motif === 'cart') {
      ctx.fillRect(292, 116, 56, 6);
      ctx.fillRect(296, 122, 48, 22);
      ctx.fillRect(284, 108, 12, 6);
      ctx.fillRect(302, 148, 10, 10);
      ctx.fillRect(330, 148, 10, 10);
    } else if (theme.motif === 'ledger') {
      // FinTech vault chart bars & keyhole emblem
      ctx.fillRect(254, 152, 14, 24);
      ctx.fillRect(274, 138, 14, 38);
      ctx.fillRect(294, 126, 14, 50);
      ctx.fillRect(314, 114, 14, 62);
      ctx.fillRect(344, 118, 36, 36);
      ctx.fillStyle = theme.bands[1];
      ctx.fillRect(356, 126, 12, 12);
      ctx.fillRect(359, 138, 6, 10);
    } else if (theme.motif === 'cloud') {
      // Cloud IAM holographic pillars & cloud crest
      ctx.fillRect(288, 134, 64, 20);
      ctx.fillRect(298, 122, 44, 14);
      ctx.fillRect(308, 114, 24, 10);
      ctx.fillRect(168, 72, 18, 178);
      ctx.fillRect(454, 72, 18, 178);
    } else if (theme.motif === 'directory') {
      // Active Directory hierarchy crown crest
      ctx.fillRect(312, 106, 16, 14);
      ctx.fillRect(318, 120, 4, 16);
      ctx.fillRect(284, 136, 72, 4);
      ctx.fillRect(284, 140, 4, 12);
      ctx.fillRect(318, 140, 4, 12);
      ctx.fillRect(352, 140, 4, 12);
      ctx.fillRect(278, 152, 16, 14);
      ctx.fillRect(312, 152, 16, 14);
      ctx.fillRect(346, 152, 16, 14);
    }
  }

  renderBattleArena(ctx, time) {
    ctx.imageSmoothingEnabled = false;
    const theme = resolveArenaTheme(this.boss);

    ctx.fillStyle = theme.bands[0];
    ctx.fillRect(0, 0, 640, 110);
    ctx.fillStyle = theme.bands[1];
    ctx.fillRect(0, 110, 640, 90);
    ctx.fillStyle = theme.bands[2];
    ctx.fillRect(0, 200, 640, 64);

    ctx.fillStyle = theme.grid;
    for (let x = 0; x < 640; x += 32) {
      ctx.fillRect(x, 0, 2, 264);
    }
    for (let y = 32; y < 264; y += 32) {
      ctx.fillRect(0, y, 640, 2);
    }

    this.renderArenaMotif(ctx, theme);

    ctx.fillStyle = theme.floor;
    ctx.fillRect(0, 264, 640, 216);
    ctx.fillStyle = theme.floorTrim;
    ctx.fillRect(0, 264, 640, 4);

    // Enemy platform
    const enemyPlatX = this.boss ? 420 : 472;
    const enemyPlatY = 196;
    const accent = this.boss ? this.boss.accentColor : (this.vuln?.accentColor || '#38e8ff');

    ctx.fillStyle = '#0d1320';
    ctx.fillRect(enemyPlatX - 80, enemyPlatY - 12, 160, 28);
    ctx.fillStyle = theme.enemyPlatform;
    ctx.fillRect(enemyPlatX - 76, enemyPlatY - 10, 152, 22);
    ctx.fillStyle = accent;
    ctx.fillRect(enemyPlatX - 72, enemyPlatY + 10, 144, 3);

    // Gym Leader standing beside their stage monster
    if (this.boss) {
      const leaderX = 556;
      const leaderY = 178;
      ctx.fillStyle = '#0d1320';
      ctx.fillRect(leaderX - 50, leaderY - 8, 100, 20);
      ctx.fillStyle = theme.leaderPlatform;
      ctx.fillRect(leaderX - 46, leaderY - 6, 92, 16);
      ctx.fillStyle = this.commandTimer > 0 ? '#fde047' : this.boss.accentColor;
      ctx.fillRect(leaderX - 44, leaderY + 8, 88, 2);

      const useCommand = this.commandTimer > 0 && this.boss.leaderCommandSprite;
      const leaderImg = this.getSprite(useCommand ? this.boss.leaderCommandSprite : this.boss.leaderSprite);
      if (leaderImg) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(leaderImg, leaderX - 48, leaderY - 94, 96, 96);
      }
    }

    // Player platform
    const playerPlatX = 148;
    const playerPlatY = 304;
    ctx.fillStyle = '#0d1320';
    ctx.fillRect(playerPlatX - 80, playerPlatY - 10, 160, 28);
    ctx.fillStyle = '#2c3d5e';
    ctx.fillRect(playerPlatX - 76, playerPlatY - 8, 152, 22);
    ctx.fillStyle = '#38f297';
    ctx.fillRect(playerPlatX - 72, playerPlatY + 12, 144, 3);

    let playerOffsetX = 0;
    if (this.phase === 'attackAnim' && this.phaseElapsed < 160) {
      playerOffsetX = Math.round(Math.sin((this.phaseElapsed / 160) * Math.PI) * 16);
    }
    const playerImg = this.getSprite(PLAYER_SPRITE_SRC);
    if (playerImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(playerImg, playerPlatX - 64 + playerOffsetX, playerPlatY - 118, 128, 128);
    }

    const enemyImg = this.getSprite(this.vuln?.monsterSprite);
    let hideEnemy = false;
    let enemyShakeX = 0;
    let enemyFlash = false;
    const hoverY = Math.round(Math.sin(time * 0.005) * 3);

    if (this.phase === 'attackAnim') {
      if (this.phaseElapsed > 120 && this.phaseElapsed < 400) {
        enemyShakeX = Math.round(Math.sin(this.phaseElapsed * 0.08) * 6);
        enemyFlash = Math.floor(this.phaseElapsed / 55) % 2 === 0;
      }
    } else if (this.phase === 'ballAnim') {
      if (this.phaseElapsed > 360) {
        hideEnemy = true;
      }
    } else if (this.phase === 'stageClear' || this.phase === 'captured') {
      hideEnemy = true;
    }

    if (!hideEnemy && !enemyFlash && enemyImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(enemyImg, enemyPlatX - 64 + enemyShakeX, enemyPlatY - 120 + hoverY, 128, 128);
    }

    if (this.phase === 'attackAnim' && this.phaseElapsed >= 110 && this.phaseElapsed <= 340) {
      const sparkColor =
        this.lastMoveEffect === 'weak'
          ? '#fde047'
          : this.lastMoveEffect === 'noisy'
            ? '#ff5e7e'
            : '#38e8ff';
      ctx.fillStyle = sparkColor;
      const spread = Math.round((this.phaseElapsed - 110) * 0.14);
      ctx.fillRect(enemyPlatX - 28 - spread, enemyPlatY - 64, 8, 8);
      ctx.fillRect(enemyPlatX + 20 + spread, enemyPlatY - 42, 8, 8);
      ctx.fillRect(enemyPlatX - 4, enemyPlatY - 82 - spread, 8, 8);
    }

    if (this.phase === 'ballAnim' || this.phase === 'stageClear' || this.phase === 'captured') {
      let bx = enemyPlatX - 16;
      let by = enemyPlatY - 24;

      if (this.phase === 'ballAnim') {
        if (this.phaseElapsed < 360) {
          const arcT = this.phaseElapsed / 360;
          bx = Math.round(148 + (enemyPlatX - 16 - 148) * arcT);
          const linearY = 260 + (enemyPlatY - 24 - 260) * arcT;
          by = Math.round(linearY - Math.sin(arcT * Math.PI) * 90);
        } else {
          const shakeT = this.phaseElapsed - 360;
          bx += Math.round(Math.sin(shakeT * 0.025) * 4);
        }
      }

      if (this.ballSprite) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(this.ballSprite, bx, by);
      }

      if (this.phase === 'stageClear' || this.phase === 'captured') {
        ctx.fillStyle = '#38f297';
        ctx.fillRect(bx - 12, by - 10, 6, 6);
        ctx.fillRect(bx + 36, by - 12, 6, 6);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx + 12, by - 20, 6, 6);

        if (this.phase === 'captured' && this.boss) {
          const badgeImg = this.getSprite(this.boss.badgeSprite);
          if (badgeImg) {
            ctx.imageSmoothingEnabled = false;
            const badgeBob = Math.round(Math.sin(time * 0.006) * 3);
            ctx.drawImage(badgeImg, bx - 16, by - 88 + badgeBob, 64, 64);
          }
        }
      }
    }

    if (
      (this.phase === 'attackAnim' && this.lastMoveEffect === 'noisy' && this.phaseElapsed < 280) ||
      this.phase === 'blocked'
    ) {
      ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
      ctx.fillRect(0, 0, 640, 480);
    }
  }

  render(ctx, time, overworldDrawFn) {
    if (!this.active) return false;
    ctx.imageSmoothingEnabled = false;

    if (this.phase === 'transition') {
      this.renderTransition(ctx, overworldDrawFn);
    } else {
      this.renderBattleArena(ctx, time);
    }
    return true;
  }
}
