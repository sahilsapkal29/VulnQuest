/**
 * Startup HQ tilemap, collision lookup, interactive Gym Leaders,
 * animated endpoints, and crisp 16-bit PNG sprite rendering.
 */

export const TILE_SIZE = 32;
export const MAP_COLS = 20;
export const MAP_ROWS = 15;

export const TILES = Object.freeze({
  FLOOR: 0,
  WALL: 1,
  DESK: 2,
  CARPET: 3,
  PLANT: 4,
  RACK: 5,
  DOORMAT: 6,
});

const SOLID_TILES = new Set([
  TILES.WALL,
  TILES.DESK,
  TILES.PLANT,
  TILES.RACK,
]);

export const PLAYER_SPAWN = Object.freeze({
  col: 9,
  row: 10,
  dir: 'up',
});

export const MAP_GRID = [
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
  [1, 4, 0, 0, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 4, 1],
  [1, 0, 2, 2, 2, 2, 0, 0, 0, 3, 3, 0, 0, 0, 2, 5, 5, 2, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 1, 1, 1, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 1, 1, 1, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 2, 2, 2, 2, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 2, 2, 2, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 0, 2, 2, 2, 0, 0, 0, 0, 3, 3, 0, 0, 5, 5, 5, 5, 0, 0, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 4, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 4, 2, 2, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 5, 5, 4, 1],
  [1, 0, 0, 0, 0, 0, 0, 0, 0, 3, 3, 0, 0, 0, 0, 0, 0, 0, 0, 1],
  [1, 4, 0, 0, 0, 0, 0, 0, 0, 6, 6, 0, 0, 0, 0, 0, 0, 0, 4, 1],
  [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1],
];

export const ENDPOINTS = [
  {
    id: 'login-terminal',
    name: 'Login Terminal',
    shortLabel: 'LOGIN',
    route: '/auth/login',
    col: 4,
    row: 3,
    primaryColor: '#38e8ff',
    glowRgba: 'rgba(56, 232, 255, ',
    icon: 'lock',
    hint: 'Weak session cookie flags and brute-force exposure suspected.',
  },
  {
    id: 'api-server',
    name: 'API Server',
    shortLabel: 'API',
    route: '/api/v1/users',
    col: 15,
    row: 3,
    primaryColor: '#38f297',
    glowRgba: 'rgba(56, 242, 151, ',
    icon: 'api',
    hint: 'Unauthenticated IDOR & verbose JSON stack trace detected.',
  },
  {
    id: 'database-rack',
    name: 'Database Rack',
    shortLabel: 'DB',
    route: 'postgres://10.0.4.12:5432',
    col: 14,
    row: 9,
    primaryColor: '#ff9f43',
    glowRgba: 'rgba(255, 159, 67, ',
    icon: 'db',
    hint: 'Unencrypted internal port & legacy default creds flagged.',
  },
];

export const GYM_LEADERS = [
  {
    id: 'gym-1',
    gymNumber: 1,
    name: 'Clara',
    title: 'E-Commerce Portal',
    col: 2,
    row: 3,
    dir: 'down',
    sprite: './assets/sprites/clara_overworld.png?v=3',
    isDirSheet: true,
    portrait: './assets/sprites/clara_portrait.png?v=2',
    portraitAlert: './assets/sprites/clara_portrait_alert.png?v=2',
    quote: 'Shop smart... and stay secure!',
    badgeId: 'sanitizer',
    badgeName: 'Sanitizer Badge',
    badgeSprite: './assets/sprites/badge_sanitizer.png?v=2',
    requiredBadgeId: null,
    requiredBadgeName: null,
    requiredLeaderName: null,
    accentColor: '#c084fc',
  },
  {
    id: 'gym-2',
    gymNumber: 2,
    name: 'Vikram',
    title: 'FinTech API',
    col: 17,
    row: 3,
    dir: 'down',
    sprite: './assets/sprites/vikram_overworld.png?v=4',
    isIdleStrip: true,
    portrait: './assets/sprites/vikram_portrait.png?v=4',
    portraitAlert: './assets/sprites/vikram_portrait_alert.png?v=4',
    quote: 'Every token has a price!',
    badgeId: 'token',
    badgeName: 'Token Badge',
    badgeSprite: './assets/sprites/badge_token.png?v=4',
    requiredBadgeId: 'sanitizer',
    requiredBadgeName: 'Sanitizer Badge',
    requiredLeaderName: 'Clara',
    accentColor: '#facc15',
  },
  {
    id: 'gym-3',
    gymNumber: 3,
    name: 'Maya',
    title: 'Cloud IAM',
    col: 4,
    row: 9,
    dir: 'down',
    sprite: './assets/sprites/maya_overworld.png?v=4',
    isIdleStrip: true,
    portrait: './assets/sprites/maya_portrait.png?v=4',
    portraitAlert: './assets/sprites/maya_portrait_alert.png?v=4',
    quote: 'Head in the cloud, eyes on every log!',
    badgeId: 'metadata',
    badgeName: 'Metadata Badge',
    badgeSprite: './assets/sprites/badge_metadata.png?v=4',
    requiredBadgeId: 'token',
    requiredBadgeName: 'Token Badge',
    requiredLeaderName: 'Vikram',
    accentColor: '#22d3ee',
  },
  {
    id: 'gym-4',
    gymNumber: 4,
    name: 'Marcus',
    title: 'Active Directory',
    col: 16,
    row: 9,
    dir: 'down',
    sprite: './assets/sprites/marcus_overworld.png?v=4',
    isIdleStrip: true,
    portrait: './assets/sprites/marcus_portrait.png?v=4',
    portraitAlert: './assets/sprites/marcus_portrait_alert.png?v=4',
    quote: 'Control the domain, control everything!',
    badgeId: 'domain-admin',
    badgeName: 'Domain Admin Badge',
    badgeSprite: './assets/sprites/badge_domain_admin.png?v=4',
    requiredBadgeId: 'metadata',
    requiredBadgeName: 'Metadata Badge',
    requiredLeaderName: 'Maya',
    accentColor: '#ef4444',
  },
];

const imageCache = new Map();

export function getSpriteImage(src) {
  if (!src) return null;
  let img = imageCache.get(src);
  if (!img) {
    img = new Image();
    img.src = src;
    imageCache.set(src, img);
  }
  return img.complete && img.naturalWidth > 0 ? img : null;
}

export function preloadOverworldSprites() {
  getSpriteImage('./assets/sprites/player_sheet.png?v=2');
  getSpriteImage('./assets/sprites/player_pentester.png?v=2');
  for (const leader of GYM_LEADERS) {
    getSpriteImage(leader.sprite);
    getSpriteImage(leader.badgeSprite);
    if (leader.portrait) getSpriteImage(leader.portrait);
    if (leader.portraitAlert) getSpriteImage(leader.portraitAlert);
  }
}

export function getTileAt(col, row) {
  if (col < 0 || col >= MAP_COLS || row < 0 || row >= MAP_ROWS) {
    return TILES.WALL;
  }
  return MAP_GRID[row][col];
}

export function getGymLeaderAt(col, row) {
  for (const leader of GYM_LEADERS) {
    if (leader.col === col && leader.row === row) {
      return leader;
    }
  }
  return null;
}

export function isGymUnlocked(leader, earnedBadges = new Set()) {
  if (!leader || !leader.requiredBadgeId) {
    return true;
  }
  return earnedBadges.has(leader.requiredBadgeId);
}

export function resetGymLeaderDirections() {
  for (const leader of GYM_LEADERS) {
    leader.dir = 'down';
  }
}

export function isSolid(col, row) {
  return SOLID_TILES.has(getTileAt(col, row)) || getGymLeaderAt(col, row) !== null;
}

export function getEndpointAt(col, row) {
  for (const endpoint of ENDPOINTS) {
    if (endpoint.col === col && endpoint.row === row) {
      return endpoint;
    }
  }
  return null;
}

function makeTileCanvas(drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx);
  return canvas;
}

function buildTileAtlas() {
  const floor = makeTileCanvas((ctx) => {
    ctx.fillStyle = '#e7dec4';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#ddd2b4';
    ctx.fillRect(0, 14, 32, 2);
    ctx.fillRect(0, 30, 32, 2);
    ctx.fillRect(14, 0, 2, 14);
    ctx.fillRect(30, 16, 2, 14);
    ctx.fillStyle = '#f2ebd5';
    ctx.fillRect(2, 2, 10, 2);
    ctx.fillRect(18, 2, 12, 2);
    ctx.fillRect(2, 18, 26, 2);
  });

  const carpet = makeTileCanvas((ctx) => {
    ctx.fillStyle = '#3c5f9c';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#4c75ba';
    ctx.fillRect(2, 2, 28, 28);
    ctx.fillStyle = '#365890';
    for (let y = 4; y < 28; y += 6) {
      for (let x = 4; x < 28; x += 6) {
        ctx.fillRect(x, y, 2, 2);
      }
    }
    ctx.fillStyle = '#9bb8e8';
    ctx.fillRect(0, 0, 2, 32);
    ctx.fillRect(30, 0, 2, 32);
  });

  const wall = makeTileCanvas((ctx) => {
    ctx.fillStyle = '#243045';
    ctx.fillRect(0, 0, 32, 32);
    ctx.fillStyle = '#586d8c';
    ctx.fillRect(0, 2, 32, 16);
    ctx.fillStyle = '#7b93b5';
    ctx.fillRect(0, 2, 32, 2);
    ctx.fillStyle = '#2d3b54';
    ctx.fillRect(0, 18, 32, 2);
    ctx.fillStyle = '#92a5bd';
    ctx.fillRect(0, 20, 32, 9);
    ctx.fillStyle = '#788ca6';
    ctx.fillRect(4, 22, 10, 5);
    ctx.fillRect(18, 22, 10, 5);
    ctx.fillStyle = '#1b2333';
    ctx.fillRect(0, 29, 32, 3);
  });

  const wallWindow = makeTileCanvas((ctx) => {
    ctx.drawImage(wall, 0, 0);
    ctx.fillStyle = '#1e2738';
    ctx.fillRect(4, 4, 24, 14);
    ctx.fillStyle = '#264f78';
    ctx.fillRect(6, 6, 20, 10);
    ctx.fillStyle = '#6ec6ff';
    ctx.fillRect(8, 7, 4, 2);
    ctx.fillRect(18, 9, 6, 2);
    ctx.fillStyle = '#b4d8f2';
    ctx.fillRect(15, 6, 2, 10);
    ctx.fillRect(7, 7, 2, 6);
  });

  const wallBoard = makeTileCanvas((ctx) => {
    ctx.drawImage(wall, 0, 0);
    ctx.fillStyle = '#2e384d';
    ctx.fillRect(3, 4, 26, 13);
    ctx.fillStyle = '#f2f5f7';
    ctx.fillRect(5, 6, 22, 9);
    ctx.fillStyle = '#2aa198';
    ctx.fillRect(7, 8, 8, 2);
    ctx.fillStyle = '#e65c4f';
    ctx.fillRect(17, 8, 7, 2);
    ctx.fillStyle = '#3b82f6';
    ctx.fillRect(7, 12, 14, 2);
  });

  const desk = makeTileCanvas((ctx) => {
    ctx.drawImage(floor, 0, 0);
    ctx.fillStyle = '#322014';
    ctx.fillRect(1, 3, 30, 27);
    ctx.fillStyle = '#b5743c';
    ctx.fillRect(3, 5, 26, 15);
    ctx.fillStyle = '#cc8b50';
    ctx.fillRect(3, 5, 26, 4);
    ctx.fillStyle = '#734520';
    ctx.fillRect(3, 20, 26, 8);
    ctx.fillStyle = '#5c3618';
    ctx.fillRect(5, 22, 9, 4);
    ctx.fillRect(18, 22, 9, 4);
    ctx.fillStyle = '#d4b483';
    ctx.fillRect(8, 23, 3, 2);
    ctx.fillRect(21, 23, 3, 2);
    ctx.fillStyle = '#262f40';
    ctx.fillRect(8, 2, 16, 11);
    ctx.fillStyle = '#142333';
    ctx.fillRect(10, 4, 12, 7);
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(11, 5, 7, 2);
    ctx.fillStyle = '#38f297';
    ctx.fillRect(11, 8, 9, 2);
    ctx.fillStyle = '#475569';
    ctx.fillRect(14, 13, 4, 2);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(10, 16, 12, 3);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(11, 17, 10, 1);
  });

  const rack = makeTileCanvas((ctx) => {
    ctx.drawImage(floor, 0, 0);
    ctx.fillStyle = '#141923';
    ctx.fillRect(3, 1, 26, 30);
    ctx.fillStyle = '#2a3447';
    ctx.fillRect(5, 3, 22, 26);
    ctx.fillStyle = '#475673';
    ctx.fillRect(5, 3, 22, 3);
    for (let y = 7; y <= 23; y += 6) {
      ctx.fillStyle = '#18202e';
      ctx.fillRect(7, y, 18, 4);
      ctx.fillStyle = '#33415c';
      ctx.fillRect(8, y + 1, 10, 2);
    }
    ctx.fillStyle = '#0d111a';
    ctx.fillRect(7, 26, 18, 2);
  });

  const plant = makeTileCanvas((ctx) => {
    ctx.drawImage(floor, 0, 0);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(7, 26, 18, 4);
    ctx.fillStyle = '#4a2511';
    ctx.fillRect(9, 19, 14, 10);
    ctx.fillStyle = '#c45b2c';
    ctx.fillRect(10, 20, 12, 8);
    ctx.fillStyle = '#de7645';
    ctx.fillRect(9, 18, 14, 3);
    ctx.fillStyle = '#184d27';
    ctx.fillRect(6, 5, 20, 14);
    ctx.fillStyle = '#2b8a44';
    ctx.fillRect(8, 7, 16, 10);
    ctx.fillStyle = '#4cc464';
    ctx.fillRect(10, 6, 6, 5);
    ctx.fillRect(16, 9, 6, 4);
    ctx.fillStyle = '#7ae582';
    ctx.fillRect(12, 7, 3, 2);
  });

  const doormat = makeTileCanvas((ctx) => {
    ctx.drawImage(floor, 0, 0);
    ctx.fillStyle = '#732121';
    ctx.fillRect(2, 6, 28, 22);
    ctx.fillStyle = '#c43b3b';
    ctx.fillRect(4, 8, 24, 18);
    ctx.fillStyle = '#e06358';
    ctx.fillRect(6, 10, 20, 2);
    ctx.fillRect(6, 22, 20, 2);
  });

  return {
    floor,
    carpet,
    wall,
    wallWindow,
    wallBoard,
    desk,
    rack,
    plant,
    doormat,
  };
}

let tileAtlas = null;

function ensureAtlas() {
  if (!tileAtlas) {
    tileAtlas = buildTileAtlas();
  }
  return tileAtlas;
}

function renderRackLEDs(ctx, col, row, time) {
  const x = col * TILE_SIZE;
  const y = row * TILE_SIZE;
  const phase = Math.floor(time / 280) + col * 3 + row;

  const leds = [
    { dy: 8, on: phase % 3 !== 0, color: '#38f297' },
    { dy: 14, on: (phase + 1) % 2 === 0, color: '#38e8ff' },
    { dy: 20, on: (phase + 2) % 4 === 0, color: '#ff5e7e' },
  ];

  for (const led of leds) {
    ctx.fillStyle = led.on ? led.color : '#222b3a';
    ctx.fillRect(x + 21, y + led.dy, 2, 2);
    ctx.fillStyle = (phase + led.dy) % 2 === 0 ? '#38e8ff' : '#1b2434';
    ctx.fillRect(x + 24, y + led.dy, 1, 2);
  }
}

function renderEndpointZone(ctx, endpoint, time, isScanned) {
  const x = endpoint.col * TILE_SIZE;
  const y = endpoint.row * TILE_SIZE;

  const pulse = 0.5 + 0.5 * Math.sin(time * 0.0055 + endpoint.col);
  const stepPulse = Math.round(pulse * 4) / 4;

  ctx.fillStyle = `${endpoint.glowRgba}${(0.12 + stepPulse * 0.16).toFixed(2)})`;
  ctx.fillRect(x - 2, y - 2, TILE_SIZE + 4, TILE_SIZE + 4);

  ctx.fillStyle = '#121826';
  ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);

  ctx.fillStyle = `${endpoint.glowRgba}${(0.22 + stepPulse * 0.25).toFixed(2)})`;
  ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);

  const inset = stepPulse > 0.5 ? 2 : 3;
  ctx.fillStyle = endpoint.primaryColor;
  ctx.fillRect(x + inset, y + inset, 6, 2);
  ctx.fillRect(x + inset, y + inset, 2, 6);
  ctx.fillRect(x + TILE_SIZE - inset - 6, y + inset, 6, 2);
  ctx.fillRect(x + TILE_SIZE - inset - 2, y + inset, 2, 6);
  ctx.fillRect(x + inset, y + TILE_SIZE - inset - 2, 6, 2);
  ctx.fillRect(x + inset, y + TILE_SIZE - inset - 6, 2, 6);
  ctx.fillRect(x + TILE_SIZE - inset - 6, y + TILE_SIZE - inset - 2, 6, 2);
  ctx.fillRect(x + TILE_SIZE - inset - 2, y + TILE_SIZE - inset - 6, 2, 6);

  const scanOffset = Math.floor(((time * 0.025 + endpoint.col * 7) % 20));
  ctx.fillStyle = `${endpoint.glowRgba}0.55)`;
  ctx.fillRect(x + 6, y + 6 + scanOffset, TILE_SIZE - 12, 2);

  ctx.fillStyle = '#f8fafc';
  if (endpoint.icon === 'lock') {
    ctx.fillRect(x + 13, y + 9, 6, 2);
    ctx.fillRect(x + 12, y + 11, 2, 3);
    ctx.fillRect(x + 18, y + 11, 2, 3);
    ctx.fillStyle = endpoint.primaryColor;
    ctx.fillRect(x + 11, y + 14, 10, 8);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 15, y + 16, 2, 4);
  } else if (endpoint.icon === 'api') {
    ctx.fillStyle = endpoint.primaryColor;
    ctx.fillRect(x + 10, y + 10, 3, 10);
    ctx.fillRect(x + 9, y + 14, 2, 2);
    ctx.fillRect(x + 19, y + 10, 3, 10);
    ctx.fillRect(x + 21, y + 14, 2, 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 15, y + 12, 2, 2);
    ctx.fillRect(x + 15, y + 16, 2, 2);
  } else {
    ctx.fillStyle = endpoint.primaryColor;
    ctx.fillRect(x + 10, y + 9, 12, 3);
    ctx.fillRect(x + 10, y + 14, 12, 3);
    ctx.fillRect(x + 10, y + 19, 12, 3);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(x + 12, y + 10, 3, 1);
    ctx.fillRect(x + 12, y + 15, 3, 1);
    ctx.fillRect(x + 12, y + 20, 3, 1);
  }

  const label = endpoint.shortLabel;
  const dotExtra = isScanned ? 7 : 0;
  const pillW = label.length * 6 + 6 + dotExtra;
  const pillX = Math.round(x + (TILE_SIZE - pillW) / 2);
  const pillY = y + TILE_SIZE - 1;

  ctx.fillStyle = 'rgba(13, 17, 27, 0.9)';
  ctx.fillRect(pillX, pillY, pillW, 10);
  ctx.fillStyle = isScanned ? '#38f297' : endpoint.primaryColor;
  ctx.fillRect(pillX, pillY, pillW, 1);
  ctx.font = 'bold 8px "Courier New", monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(label, pillX + 3, pillY + 2);

  if (isScanned) {
    ctx.fillStyle = '#38f297';
    ctx.fillRect(pillX + pillW - 6, pillY + 3, 4, 4);
  }
}

function renderGymLeader(ctx, leader, time, isDefeated, isPlayerAdjacent) {
  const x = leader.col * TILE_SIZE;
  const y = leader.row * TILE_SIZE;
  const img = getSpriteImage(leader.sprite);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.fillRect(x + 6, y + 26, 20, 5);

  if (img) {
    ctx.imageSmoothingEnabled = false;
    if (leader.isDirSheet) {
      const dirRow = PLAYER_DIR_ROWS[leader.dir] ?? 0;
      const frame = Math.floor(time / 480) % 2;
      ctx.drawImage(img, frame * 32, dirRow * 32, 32, 32, x, y - 2, 32, 32);
    } else if (leader.isIdleStrip) {
      const frame = Math.floor(time / 480) % 2;
      if (leader.dir === 'right') {
        ctx.save();
        ctx.translate(x + TILE_SIZE / 2, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, frame * 32, 0, 32, 32, -TILE_SIZE / 2, y - 2, 32, 32);
        ctx.restore();
      } else {
        ctx.drawImage(img, frame * 32, 0, 32, 32, x, y - 2, 32, 32);
      }
    } else {
      const bobY = Math.round(Math.sin(time * 0.004 + leader.col) * 1);
      ctx.drawImage(img, x - 6, y - 14 + bobY, 44, 44);
    }
  } else {
    ctx.fillStyle = leader.accentColor;
    ctx.fillRect(x + 8, y + 4, 16, 22);
  }

  // Nameplate above leader
  const name = leader.name.toUpperCase();
  const badgeExtra = isDefeated ? 10 : 0;
  const pillW = name.length * 5 + 8 + badgeExtra;
  const pillX = Math.round(x + (TILE_SIZE - pillW) / 2);
  const pillY = y - 10;

  ctx.fillStyle = 'rgba(13, 17, 27, 0.9)';
  ctx.fillRect(pillX, pillY, pillW, 10);
  ctx.fillStyle = isDefeated ? '#fde047' : leader.accentColor;
  ctx.fillRect(pillX, pillY, pillW, 1);
  ctx.font = 'bold 8px "Courier New", monospace';
  ctx.textBaseline = 'top';
  ctx.fillText(name, pillX + 4, pillY + 2);

  if (isDefeated) {
    const badgeImg = getSpriteImage(leader.badgeSprite);
    if (badgeImg) {
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(badgeImg, pillX + pillW - 10, pillY + 1, 8, 8);
    }
  }

  // Subtle GYM 1..GYM 4 tag below leader (no glowing box)
  const gymTag = `GYM ${leader.gymNumber}`;
  const tagW = gymTag.length * 5 + 6;
  const tagX = Math.round(x + (TILE_SIZE - tagW) / 2);
  const tagY = y + 29;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
  ctx.fillRect(tagX, tagY, tagW, 9);
  ctx.fillStyle = isDefeated ? '#fde047' : '#94a3b8';
  ctx.fillRect(tagX, tagY, tagW, 1);
  ctx.fillStyle = isDefeated ? '#fde047' : '#cbd5e1';
  ctx.fillText(gymTag, tagX + 3, tagY + 1);

  // Floating [E] prompt when player is standing adjacent to this leader
  if (isPlayerAdjacent) {
    const bob = Math.round(Math.sin(time * 0.008) * 1.5);
    const promptText = '[E]';
    const promptW = promptText.length * 5 + 8;
    const promptX = Math.round(x + (TILE_SIZE - promptW) / 2);
    const promptY = pillY - 14 + bob;

    ctx.fillStyle = '#0f172a';
    ctx.fillRect(promptX - 1, promptY - 1, promptW + 2, 12);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(promptX, promptY, promptW, 10);
    // Tiny downward speech-pointer tip
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(Math.round(x + TILE_SIZE / 2) - 1, promptY + 11, 2, 2);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(Math.round(x + TILE_SIZE / 2) - 1, promptY + 10, 2, 1);

    ctx.fillStyle = '#0f172a';
    ctx.fillText(promptText, promptX + 4, promptY + 1);
  }
}

const PLAYER_SHEET_SRC = './assets/sprites/player_sheet.png?v=2';
const PLAYER_CELL_SIZE = 32;
const PLAYER_DIR_ROWS = Object.freeze({
  down: 0,
  up: 1,
  right: 2,
  left: 3,
});
const PLAYER_WALK_CYCLE = [0, 1, 0, 2];
const PLAYER_FRAME_MS = 75;

export function renderPlayerSprite(ctx, player, dirDeltas, bumpDurationMs) {
  ctx.imageSmoothingEnabled = false;

  let bumpOffsetX = 0;
  let bumpOffsetY = 0;
  if (!player.isMoving && player.bumpTimer > 0) {
    const bumpPhase = Math.sin((player.bumpTimer / bumpDurationMs) * Math.PI);
    const { dx, dy } = dirDeltas[player.bumpDir];
    bumpOffsetX = Math.round(dx * bumpPhase * 2);
    bumpOffsetY = Math.round(dy * bumpPhase * 2);
  }

  const baseX = Math.round(player.pixelX) + bumpOffsetX;
  const baseY = Math.round(player.pixelY) + bumpOffsetY;

  ctx.fillStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.fillRect(Math.round(player.pixelX) + 7, Math.round(player.pixelY) + 26, 18, 5);

  const row = PLAYER_DIR_ROWS[player.dir] ?? 0;
  const col = player.isMoving
    ? PLAYER_WALK_CYCLE[Math.floor(player.animTimer / PLAYER_FRAME_MS) % PLAYER_WALK_CYCLE.length]
    : 0;

  const sheetImg = getSpriteImage(PLAYER_SHEET_SRC);
  if (sheetImg) {
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(
      sheetImg,
      col * PLAYER_CELL_SIZE,
      row * PLAYER_CELL_SIZE,
      PLAYER_CELL_SIZE,
      PLAYER_CELL_SIZE,
      baseX,
      baseY - 2,
      TILE_SIZE,
      TILE_SIZE
    );
  } else {
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(baseX + 8, baseY + 6, 16, 22);
  }
}

export function renderMap(ctx, time, scannedIds = new Set(), earnedBadges = new Set(), player = null) {
  ctx.imageSmoothingEnabled = false;
  const atlas = ensureAtlas();

  for (let row = 0; row < MAP_ROWS; row += 1) {
    for (let col = 0; col < MAP_COLS; col += 1) {
      const tile = MAP_GRID[row][col];
      const x = col * TILE_SIZE;
      const y = row * TILE_SIZE;

      switch (tile) {
        case TILES.WALL:
          if (row === 0 && (col === 4 || col === 15)) {
            ctx.drawImage(atlas.wallWindow, x, y);
          } else if (row === 0 && (col === 9 || col === 10)) {
            ctx.drawImage(atlas.wallBoard, x, y);
          } else {
            ctx.drawImage(atlas.wall, x, y);
          }
          break;
        case TILES.DESK:
          ctx.drawImage(atlas.desk, x, y);
          break;
        case TILES.CARPET:
          ctx.drawImage(atlas.carpet, x, y);
          break;
        case TILES.PLANT:
          ctx.drawImage(atlas.plant, x, y);
          break;
        case TILES.RACK:
          ctx.drawImage(atlas.rack, x, y);
          renderRackLEDs(ctx, col, row, time);
          break;
        case TILES.DOORMAT:
          ctx.drawImage(atlas.doormat, x, y);
          break;
        case TILES.FLOOR:
        default:
          ctx.drawImage(atlas.floor, x, y);
          break;
      }
    }
  }

  for (const endpoint of ENDPOINTS) {
    renderEndpointZone(ctx, endpoint, time, scannedIds.has(endpoint.id));
  }

  for (const leader of GYM_LEADERS) {
    const isAdjacent =
      player !== null &&
      Math.abs(player.tileX - leader.col) + Math.abs(player.tileY - leader.row) === 1;
    renderGymLeader(ctx, leader, time, earnedBadges.has(leader.badgeId), isAdjacent);
  }
}
