/**
 * Turn-based VAPT Battle Engine & GBA transition renderer for VulnQuest.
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

const MONSTER_PALETTE = Object.freeze({
  K: '#0f172a', // Dark outline
  W: '#f8fafc', // Highlight white
  C: '#38e8ff', // Cyan
  B: '#0284c7', // Deep cyan/blue
  G: '#38f297', // Emerald green
  E: '#15803d', // Dark green
  R: '#ff5e7e', // Crimson/pink
  D: '#be123c', // Dark red
  A: '#ff9f43', // Amber/orange
  Y: '#fde047', // Gold/yellow
  P: '#c084fc', // Purple
  V: '#6b21a8', // Deep violet
  S: '#475569', // Slate steel
  M: '#94a3b8', // Light metal
});

const MONSTER_GRIDS = {
  xss: [
    '..KK........KK..',
    '..KCK......KCK..',
    '..KCCKKKKKKCCK..',
    '...KCCCCCCCCK...',
    '..KCCBBBBBBCCK..',
    '.KCBKWWKKWWKBCK.',
    '.KCBKWKCCKWKBCK.',
    '.KCCBBBBBBBBCCK.',
    '..KCBBBBBBBBCCK.',
    '..KCBKWKKWKBCCK.',
    '...KCBWWWWKBCK..',
    '..KKCCBBBBCCKK..',
    '.KCCK.KCCK.KCCK.',
    '.KCK..KBBK..KCK.',
    '..K...K..K...K..',
    '................',
  ],
  sqli: [
    '....KKKKKKKK....',
    '..KKRRRRRRRRKK..',
    '.KRRRRRRRRRRRRK.',
    '.KRDDDDDDDDDDRK.',
    '.KRKWWKDDKWWKRK.',
    '.KRKWKDDDDKWKRK.',
    '.KRRRRDDDDDRRRK.',
    '.KRKWRWKWWKWRKK.',
    '..KKWKKWKKWKK...',
    '..KDDDDDDDDDDK..',
    '.KDRRRRRRRRRRDK.',
    '.KDRMMMMMMMMRDK.',
    '.KDRRRRRRRRRRDK.',
    '..KKDRRRRRRDKK..',
    '....KKKKKKKK....',
    '................',
  ],
  idor: [
    '.....KKKKKK.....',
    '...KKGGGGGGKK...',
    '..KGGGGGGGGGGK..',
    '.KGGEEEEEEEEGGK.',
    '.KGEKKKKKKKKKEK.',
    '.KGEKWWWWWWKGEK.',
    '.KGEKWKCCKWKGEK.',
    '.KGEKWWWWWWKGEK.',
    '.KGGEEEEEEEEGGK.',
    '..KGGGGKKGGGGK..',
    '...KKGGKKGGKK...',
    '.....KGKKGK.....',
    '.....KGGGGK.....',
    '.....KGKKGK.....',
    '.....KKKKKK.....',
    '................',
  ],
  auth: [
    '....KKKKKKKK....',
    '...KAAAAAAAAK...',
    '..KAAK....KAAK..',
    '..KAK......KAK..',
    '..KAK......KAK..',
    '.KKAAKKKKKKAAKK.',
    '.KYYYYYYYYYYYYK.',
    '.KYAAAAAAAAAYYK.',
    '.KYAKWKKKKWKAYK.',
    '.KYAKKRRRRKKAYK.',
    '.KYAAAAKKAAAAYK.',
    '.KYAAAAKKAAAAYK.',
    '.KYYYYYKKYYYYYK.',
    '..KKKKKKKKKKKK..',
    '................',
    '................',
  ],
  cors: [
    '.......KK.......',
    '......KPPK......',
    '..KK.KPPPPK.KK..',
    '.KPPKKPVVPKKPPK.',
    '.KPVPPPPPPPPVPK.',
    '..KKPVKWWKVPKK..',
    '...KPVKCCKVPK...',
    '..KPPPPVVPPPPK..',
    '.KPVPKPPPPKPVPK.',
    '.KPPK.KPPK.KPPK.',
    '..KK..KVVk..KK..',
    '......KPPK......',
    '.....KPVVPK.....',
    '....KPK..KPK....',
    '....KK....KK....',
    '................',
  ],
};

// Fix any lowercase typo in cors row 10 safely via uppercase normalization when rendering
const PENTESTER_BACK_GRID = [
  '.....KKKKKK.....',
  '....KSSSSSSK....',
  '...KSSSSSSSSK...',
  '...KSSCCCCSSK...',
  '...KSSSSSSSSK...',
  '....KSSSSSSK....',
  '..KKKMMMMMMKKK..',
  '.KSSMMMMMMMMSSK.',
  '.KSSMMGGGGMMSSK.',
  '.KSSMMMMMMMMSSK.',
  '.KSSMMMMMMMMSSK.',
  '..KKMMMMMMMMKK..',
  '...KSSSSSSSSK...',
  '...KSSKKKKSSK...',
  '...KSS....SSK...',
  '...KKK....KKK...',
];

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

function buildScaledSprite(grid, palette, scale = 5) {
  const size = 16 * scale;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  for (let y = 0; y < grid.length; y += 1) {
    const row = grid[y];
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x].toUpperCase();
      const color = palette[ch];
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
    this.verification = 100;
    this.wafAlert = 0;
    this.logMessage = '';
    this.selectedMoveIndex = 0;

    this.lastMoveEffect = 'neutral';
    this.ballResult = { success: false, shakes: 2 };

    this.sprites = null;
    this.backSprite = null;
    this.ballSprite = null;
  }

  ensureSprites() {
    if (this.sprites) return;
    this.sprites = {};
    for (const [key, grid] of Object.entries(MONSTER_GRIDS)) {
      this.sprites[key] = buildScaledSprite(grid, MONSTER_PALETTE, 5);
    }
    this.backSprite = buildScaledSprite(PENTESTER_BACK_GRID, MONSTER_PALETTE, 5);
    this.ballSprite = buildScaledSprite(POC_BALL_GRID, MONSTER_PALETTE, 2);
  }

  startEncounter(vuln, endpoint) {
    this.ensureSprites();
    this.active = true;
    this.phase = 'transition';
    this.phaseElapsed = 0;
    this.vuln = vuln;
    this.endpoint = endpoint;
    this.verification = 100;
    this.wafAlert = 0;
    this.selectedMoveIndex = 0;
    this.lastMoveEffect = 'neutral';
    this.logMessage = `A wild ${vuln.name} appeared at ${endpoint.name}!`;
    this.notify();
  }

  notify() {
    this.onStateChange({
      active: this.active,
      phase: this.phase,
      vuln: this.vuln,
      endpoint: this.endpoint,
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

  moveSelection(delta) {
    if (this.phase !== 'playerTurn') return;
    const count = BATTLE_MOVES.length;
    this.selectedMoveIndex = (this.selectedMoveIndex + delta + count) % count;
    this.notify();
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
    this.active = false;
    this.phase = 'idle';
    this.notify();
    this.onExit(outcome, this.vuln);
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
        this.logMessage = `Gotcha! ${this.vuln.name} was captured and added to VulnDex!`;
        this.onCapture(this.vuln);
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
    overworldDrawFn();
    const t = this.phaseElapsed;

    if (t < 360) {
      // Rapid classic GBA encounter strobe flashes
      const step = Math.floor(t / 60);
      if (step % 2 === 0) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.86)';
        ctx.fillRect(0, 0, 640, 480);
      } else {
        ctx.fillStyle = 'rgba(10, 14, 24, 0.48)';
        ctx.fillRect(0, 0, 640, 480);
      }
    } else {
      // Horizontal GBA shutter wipe closing into battle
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
    // Crisp cyber-arena sky bands (top 336px above bottom HUD box)
    ctx.fillStyle = '#11192b';
    ctx.fillRect(0, 0, 640, 110);
    ctx.fillStyle = '#17233b';
    ctx.fillRect(0, 110, 640, 90);
    ctx.fillStyle = '#1e2f4f';
    ctx.fillRect(0, 200, 640, 64);

    // Subtle pixel network horizon lines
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
    const enemyPlatX = 475;
    const enemyPlatY = 190;
    ctx.fillStyle = '#0d1320';
    ctx.fillRect(enemyPlatX - 78, enemyPlatY - 12, 156, 28);
    ctx.fillStyle = '#2d3f60';
    ctx.fillRect(enemyPlatX - 74, enemyPlatY - 10, 148, 22);
    ctx.fillStyle = this.vuln ? this.vuln.accentColor : '#38e8ff';
    ctx.fillRect(enemyPlatX - 70, enemyPlatY + 10, 140, 3);

    // Player platform ellipse (bottom-left)
    const playerPlatX = 148;
    const playerPlatY = 304;
    ctx.fillStyle = '#0d1320';
    ctx.fillRect(playerPlatX - 80, playerPlatY - 10, 160, 28);
    ctx.fillStyle = '#2c3d5e';
    ctx.fillRect(playerPlatX - 76, playerPlatY - 8, 152, 22);
    ctx.fillStyle = '#38f297';
    ctx.fillRect(playerPlatX - 72, playerPlatY + 12, 144, 3);

    // Player pentester back-sprite (nudges forward during attack)
    let playerOffsetX = 0;
    if (this.phase === 'attackAnim' && this.phaseElapsed < 160) {
      playerOffsetX = Math.round(Math.sin((this.phaseElapsed / 160) * Math.PI) * 16);
    }
    ctx.drawImage(this.backSprite, playerPlatX - 40 + playerOffsetX, playerPlatY - 76);

    // Enemy vulnerability sprite
    const spriteKey = this.vuln ? this.vuln.spriteType : 'xss';
    const enemySprite = this.sprites[spriteKey] || this.sprites.xss;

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

    if (!hideEnemy && !enemyFlash) {
      ctx.drawImage(enemySprite, enemyPlatX - 40 + enemyShakeX, enemyPlatY - 84 + hoverY);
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
      ctx.fillRect(enemyPlatX - 24 - spread, enemyPlatY - 56, 8, 8);
      ctx.fillRect(enemyPlatX + 18 + spread, enemyPlatY - 38, 8, 8);
      ctx.fillRect(enemyPlatX - 4, enemyPlatY - 72 - spread, 8, 8);
    }

    // PoC Ball throw & shake animation
    if (this.phase === 'ballAnim' || this.phase === 'captured') {
      let bx = enemyPlatX - 16;
      let by = enemyPlatY - 22;

      if (this.phase === 'ballAnim') {
        if (this.phaseElapsed < 360) {
          const arcT = this.phaseElapsed / 360;
          bx = Math.round(148 + (enemyPlatX - 16 - 148) * arcT);
          const linearY = 260 + (enemyPlatY - 22 - 260) * arcT;
          by = Math.round(linearY - Math.sin(arcT * Math.PI) * 90);
        } else {
          // Shake on enemy platform
          const shakeT = this.phaseElapsed - 360;
          const shakePhase = Math.sin(shakeT * 0.025) * 4;
          bx += Math.round(shakePhase);
        }
      }

      ctx.drawImage(this.ballSprite, bx, by);

      if (this.phase === 'captured') {
        // Capture success stars
        ctx.fillStyle = '#38f297';
        ctx.fillRect(bx - 12, by - 10, 6, 6);
        ctx.fillRect(bx + 36, by - 12, 6, 6);
        ctx.fillStyle = '#fde047';
        ctx.fillRect(bx + 12, by - 20, 6, 6);
      }
    }

    // Subtle red WAF warning flash on high alert or blocked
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

    if (this.phase === 'transition') {
      this.renderTransition(ctx, overworldDrawFn);
    } else {
      this.renderBattleArena(ctx, time);
    }
    return true;
  }
}
