/**
 * Turn-based VAPT Battle Engine & GBA sprite renderer for VulnQuest.
 * Renders transparent 64x64 / 32x32 PNG sprites with imageSmoothingEnabled = false.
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

const PLAYER_SPRITE_SRC = './assets/sprites/player_pentester.png';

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
  constructor({ onStateChange, onCapture, onExit }) {
    this.onStateChange = onStateChange;
    this.onCapture = onCapture;
    this.onExit = onExit;

    this.active = false;
    this.phase = 'idle'; // 'transition' | 'playerTurn' | 'attackAnim' | 'ballAnim' | 'captured' | 'blocked'
    this.phaseElapsed = 0;

    this.vuln = null;
    this.endpoint = null;
    this.leader = null;
    this.verification = 100;
    this.wafAlert = 0;
    this.logMessage = '';
    this.selectedMoveIndex = 0;

    this.lastMoveEffect = 'neutral';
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

  preloadAssets(vulnerabilities = [], gymLeaders = []) {
    if (!this.ballSprite) {
      this.ballSprite = buildBallSprite();
    }
    this.getSprite(PLAYER_SPRITE_SRC);
    for (const v of vulnerabilities) {
      if (v.monsterSprite) this.getSprite(v.monsterSprite);
    }
    for (const leader of gymLeaders) {
      this.getSprite(leader.sprite);
      this.getSprite(leader.badgeSprite);
      if (leader.ace?.monsterSprite) this.getSprite(leader.ace.monsterSprite);
    }
  }

  startEncounter(vuln, endpoint, leader = null) {
    if (!this.ballSprite) {
      this.ballSprite = buildBallSprite();
    }
    this.getSprite(PLAYER_SPRITE_SRC);
    if (vuln.monsterSprite) this.getSprite(vuln.monsterSprite);
    if (leader) {
      this.getSprite(leader.sprite);
      this.getSprite(leader.badgeSprite);
    }

    this.active = true;
    this.phase = 'transition';
    this.phaseElapsed = 0;
    this.vuln = vuln;
    this.endpoint = endpoint;
    this.leader = leader;
    this.verification = 100;
    this.wafAlert = 0;
    this.selectedMoveIndex = 0;
    this.lastMoveEffect = 'neutral';
    this.logMessage = leader
      ? `Gym Leader ${leader.name} sent out ${vuln.name}!`
      : `A wild ${vuln.name} appeared at ${endpoint.name}!`;
    this.notify();
  }

  notify() {
    this.onStateChange({
      active: this.active,
      phase: this.phase,
      vuln: this.vuln,
      endpoint: this.endpoint,
      leader: this.leader,
      verification: this.verification,
      wafAlert: this.wafAlert,
      logMessage: this.logMessage,
      selectedMoveIndex: this.selectedMoveIndex,
      captureOdds: this.getCaptureChance(),
    });
  }

  getCaptureChance() {
    if (this.verification <= 0) return 1;
    return Math.min(0.95, Math.max(0.15, 0.15 + ((100 - this.verification) / 100) * 0.8));
  }

  setSelection(index) {
    if (this.phase !== 'playerTurn') return;
    if (index >= 0 && index < BATTLE_MOVES.length) {
      this.selectedMoveIndex = index;
      this.notify();
    }
  }

  executeMove(index = this.selectedMoveIndex) {
    if (!this.active) return;

    if (this.phase === 'captured' || this.phase === 'blocked') {
      this.finishBattle();
      return;
    }

    if (this.phase !== 'playerTurn') return;

    const move = BATTLE_MOVES[index];
    if (!move) return;
    this.selectedMoveIndex = index;

    if (move.name === 'Throw PoC Ball') {
      const chance = this.getCaptureChance();
      const caught = Math.random() <= chance;
      this.ballResult = {
        success: caught,
        shakes: caught ? 3 : 2,
      };
      this.phase = 'ballAnim';
      this.phaseElapsed = 0;
      this.logMessage = `Threw PoC Ball at ${this.vuln.name}!`;
      this.notify();
      return;
    }

    const isWeak = this.vuln.weakMoves.includes(move.name);
    const isNoisy = this.vuln.noisyMoves.includes(move.name);

    let damage = 22;
    let wafDelta = 15;
    let effectType = 'neutral';
    let message = `Used ${move.name}! Probed target surface. Verification -22% (+15% WAF).`;

    if (isWeak) {
      damage = 40;
      wafDelta = 10;
      effectType = 'weak';
      message = `Used ${move.name}! Super Effective! Verification -40% (+10% WAF).`;
    } else if (isNoisy) {
      damage = 10;
      wafDelta = 35;
      effectType = 'noisy';
      message = `Used ${move.name}! WAF detected anomalous traffic! (+35% WAF Alert, -10% Verif.)`;
    }

    this.verification = Math.max(0, this.verification - damage);
    this.wafAlert = Math.min(100, this.wafAlert + wafDelta);
    this.lastMoveEffect = effectType;
    this.logMessage = message;
    this.phase = 'attackAnim';
    this.phaseElapsed = 0;
    this.notify();
  }

  finishBattle() {
    const outcome = this.phase;
    const vuln = this.vuln;
    const leader = this.leader;
    this.active = false;
    this.phase = 'idle';
    this.notify();
    this.onExit(outcome, vuln, leader);
  }

  update(dt) {
    if (!this.active) return;
    this.phaseElapsed += dt;

    if (this.phase === 'transition' && this.phaseElapsed >= TRANSITION_MS) {
      this.phase = 'playerTurn';
      this.phaseElapsed = 0;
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
        this.phase = 'captured';
        this.phaseElapsed = 0;
        this.logMessage = this.leader
          ? `Gotcha! Captured ${this.vuln.name} & earned the ${this.leader.badgeName}!`
          : `Gotcha! ${this.vuln.name} was captured and added to VulnDex!`;
        this.onCapture(this.vuln, this.leader);
        this.notify();
      } else {
        this.wafAlert = Math.min(100, this.wafAlert + 20);
        if (this.wafAlert >= 100) {
          this.phase = 'blocked';
          this.phaseElapsed = 0;
          this.logMessage = `${this.vuln.name} broke free and triggered WAF 100%! IP blocked!`;
          this.notify();
        } else {
          this.phase = 'playerTurn';
          this.phaseElapsed = 0;
          this.logMessage = `Oh no! ${this.vuln.name} evaded the PoC Ball! (+20% WAF Alert)`;
          this.notify();
        }
      }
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

  renderBattleArena(ctx, time) {
    ctx.imageSmoothingEnabled = false;

    // Cyber-arena sky bands
    ctx.fillStyle = '#11192b';
    ctx.fillRect(0, 0, 640, 110);
    ctx.fillStyle = '#17233b';
    ctx.fillRect(0, 110, 640, 90);
    ctx.fillStyle = '#1e2f4f';
    ctx.fillRect(0, 200, 640, 64);

    ctx.fillStyle = 'rgba(56, 232, 255, 0.08)';
    for (let x = 0; x < 640; x += 32) {
      ctx.fillRect(x, 0, 2, 264);
    }
    for (let y = 32; y < 264; y += 32) {
      ctx.fillRect(0, y, 640, 2);
    }

    // Arena floor
    ctx.fillStyle = '#24314a';
    ctx.fillRect(0, 264, 640, 216);
    ctx.fillStyle = '#334669';
    ctx.fillRect(0, 264, 640, 4);

    // Enemy platform ellipse (top-right)
    const enemyPlatX = this.leader ? 426 : 472;
    const enemyPlatY = 196;
    ctx.fillStyle = '#0d1320';
    ctx.fillRect(enemyPlatX - 80, enemyPlatY - 12, 160, 28);
    ctx.fillStyle = '#2d3f60';
    ctx.fillRect(enemyPlatX - 76, enemyPlatY - 10, 152, 22);
    ctx.fillStyle = this.vuln ? this.vuln.accentColor : '#38e8ff';
    ctx.fillRect(enemyPlatX - 72, enemyPlatY + 10, 144, 3);

    // Optional Gym Leader platform beside enemy monster
    if (this.leader) {
      const leaderX = 556;
      const leaderY = 178;
      ctx.fillStyle = '#0d1320';
      ctx.fillRect(leaderX - 50, leaderY - 8, 100, 20);
      ctx.fillStyle = '#263450';
      ctx.fillRect(leaderX - 46, leaderY - 6, 92, 16);
      ctx.fillStyle = this.leader.accentColor;
      ctx.fillRect(leaderX - 44, leaderY + 8, 88, 2);

      const leaderImg = this.getSprite(this.leader.sprite);
      if (leaderImg) {
        ctx.imageSmoothingEnabled = false;
        ctx.drawImage(leaderImg, leaderX - 48, leaderY - 94, 96, 96);
      }
    }

    // Player platform ellipse (bottom-left)
    const playerPlatX = 148;
    const playerPlatY = 308;
    ctx.fillStyle = '#0d1320';
    ctx.fillRect(playerPlatX - 80, playerPlatY - 10, 160, 28);
    ctx.fillStyle = '#2c3d5e';
    ctx.fillRect(playerPlatX - 76, playerPlatY - 8, 152, 22);
    ctx.fillStyle = '#38f297';
    ctx.fillRect(playerPlatX - 72, playerPlatY + 12, 144, 3);

    // Player pentester 64x64 PNG scaled 2x -> 128x128 cleanly
    let playerOffsetX = 0;
    if (this.phase === 'attackAnim' && this.phaseElapsed < 160) {
      playerOffsetX = Math.round(Math.sin((this.phaseElapsed / 160) * Math.PI) * 16);
    }
    const playerImg = this.getSprite(PLAYER_SPRITE_SRC);
    if (playerImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(playerImg, playerPlatX - 64 + playerOffsetX, playerPlatY - 118, 128, 128);
    }

    // Enemy vulnerability 64x64 PNG scaled 2x -> 128x128 cleanly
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
    } else if (this.phase === 'captured') {
      hideEnemy = true;
    }

    if (!hideEnemy && !enemyFlash && enemyImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(enemyImg, enemyPlatX - 64 + enemyShakeX, enemyPlatY - 120 + hoverY, 128, 128);
    }

    // Attack impact spark pixels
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

    // PoC Ball throw, shake, and captured Gym Badge showcase
    if (this.phase === 'ballAnim' || this.phase === 'captured') {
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

      if (this.phase === 'captured') {
        ctx.fillStyle = '#38f297';
        ctx.fillRect(bx - 12, by - 10, 6, 6);
        ctx.fillRect(bx + 36, by - 12, 6, 6);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx + 12, by - 20, 6, 6);

        if (this.leader) {
          const badgeImg = this.getSprite(this.leader.badgeSprite);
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
