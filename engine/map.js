/**
 * Startup HQ tilemap, collision lookup, and animated Vulnerable Endpoint zones
 * for VulnQuest (20x15 grid of 32x32 px tiles -> 640x480 GBA viewport).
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

/**
 * 20x15 "Startup HQ" office layout.
 * Solid desks, interior partitions, server racks, and plants enclose
 * walkable corridors leading to the 3 Vulnerable Endpoint pads.
 */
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

/**
 * Three glowing animated Vulnerable Endpoint zones in Startup HQ.
 */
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

/**
 * Returns the tile ID at (col, row), or WALL if out of map bounds.
 */
export function getTileAt(col, row) {
  if (col < 0 || col >= MAP_COLS || row < 0 || row >= MAP_ROWS) {
    return TILES.WALL;
  }
  return MAP_GRID[row][col];
}

/**
 * Returns true if the tile at (col, row) blocks player movement.
 */
export function isSolid(col, row) {
  return SOLID_TILES.has(getTileAt(col, row));
}

/**
 * Returns the Vulnerable Endpoint object at (col, row), or null if none.
 */
export function getEndpointAt(col, row) {
  for (const endpoint of ENDPOINTS) {
    if (endpoint.col === col && endpoint.row === row) {
      return endpoint;
    }
  }
  return null;
}

/**
 * Creates a crisp 32x32 offscreen canvas with pixel smoothing disabled.
 */
function makeTileCanvas(drawFn) {
  const canvas = document.createElement('canvas');
  canvas.width = TILE_SIZE;
  canvas.height = TILE_SIZE;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx);
  return canvas;
}

/**
 * Pre-renders static GBA FireRed-style tiles onto offscreen canvases.
 */
function buildTileAtlas() {
  const floor = makeTileCanvas((ctx) => {
    // Warm FireRed office hardwood/tile floor
    ctx.fillStyle = '#e7dec4';
    ctx.fillRect(0, 0, 32, 32);

    // Subtle alternating plank shading
    ctx.fillStyle = '#ddd2b4';
    ctx.fillRect(0, 14, 32, 2);
    ctx.fillRect(0, 30, 32, 2);
    ctx.fillRect(14, 0, 2, 14);
    ctx.fillRect(30, 16, 2, 14);

    // Soft top highlight pixels
    ctx.fillStyle = '#f2ebd5';
    ctx.fillRect(2, 2, 10, 2);
    ctx.fillRect(18, 2, 12, 2);
    ctx.fillRect(2, 18, 26, 2);
  });

  const carpet = makeTileCanvas((ctx) => {
    // FireRed indigo/cobalt tech carpet runner
    ctx.fillStyle = '#3c5f9c';
    ctx.fillRect(0, 0, 32, 32);

    ctx.fillStyle = '#4c75ba';
    ctx.fillRect(2, 2, 28, 28);

    // Subtle woven pixel grid
    ctx.fillStyle = '#365890';
    for (let y = 4; y < 28; y += 6) {
      for (let x = 4; x < 28; x += 6) {
        ctx.fillRect(x, y, 2, 2);
      }
    }

    // Crisp side trim
    ctx.fillStyle = '#9bb8e8';
    ctx.fillRect(0, 0, 2, 32);
    ctx.fillRect(30, 0, 2, 32);
  });

  const wall = makeTileCanvas((ctx) => {
    // Classic Pokémon interior steel-blue & slate wainscoting wall
    ctx.fillStyle = '#243045';
    ctx.fillRect(0, 0, 32, 32);

    // Upper painted drywall
    ctx.fillStyle = '#586d8c';
    ctx.fillRect(0, 2, 32, 16);

    // Subtle top molding
    ctx.fillStyle = '#7b93b5';
    ctx.fillRect(0, 2, 32, 2);

    // Wainscoting divider rail
    ctx.fillStyle = '#2d3b54';
    ctx.fillRect(0, 18, 32, 2);

    // Lower paneled trim
    ctx.fillStyle = '#92a5bd';
    ctx.fillRect(0, 20, 32, 9);
    ctx.fillStyle = '#788ca6';
    ctx.fillRect(4, 22, 10, 5);
    ctx.fillRect(18, 22, 10, 5);

    // Baseboard shadow
    ctx.fillStyle = '#1b2333';
    ctx.fillRect(0, 29, 32, 3);
  });

  const wallWindow = makeTileCanvas((ctx) => {
    ctx.drawImage(wall, 0, 0);
    // Retro office glass window overlooking night skyline
    ctx.fillStyle = '#1e2738';
    ctx.fillRect(4, 4, 24, 14);
    ctx.fillStyle = '#264f78';
    ctx.fillRect(6, 6, 20, 10);
    ctx.fillStyle = '#6ec6ff';
    ctx.fillRect(8, 7, 4, 2);
    ctx.fillRect(18, 9, 6, 2);
    // Window mullion & shine
    ctx.fillStyle = '#b4d8f2';
    ctx.fillRect(15, 6, 2, 10);
    ctx.fillRect(7, 7, 2, 6);
  });

  const wallBoard = makeTileCanvas((ctx) => {
    ctx.drawImage(wall, 0, 0);
    // Startup HQ architecture whiteboard on wall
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
    // Floor underneath desk shadow
    ctx.drawImage(floor, 0, 0);

    // Outer pixel outline
    ctx.fillStyle = '#322014';
    ctx.fillRect(1, 3, 30, 27);

    // Desk wood surface
    ctx.fillStyle = '#b5743c';
    ctx.fillRect(3, 5, 26, 15);
    ctx.fillStyle = '#cc8b50';
    ctx.fillRect(3, 5, 26, 4);

    // Desk front panel & drawers
    ctx.fillStyle = '#734520';
    ctx.fillRect(3, 20, 26, 8);
    ctx.fillStyle = '#5c3618';
    ctx.fillRect(5, 22, 9, 4);
    ctx.fillRect(18, 22, 9, 4);

    // Drawer handles
    ctx.fillStyle = '#d4b483';
    ctx.fillRect(8, 23, 3, 2);
    ctx.fillRect(21, 23, 3, 2);

    // Retro GBA workstation monitor & keyboard
    ctx.fillStyle = '#262f40';
    ctx.fillRect(8, 2, 16, 11);
    ctx.fillStyle = '#142333';
    ctx.fillRect(10, 4, 12, 7);
    // Code lines on monitor
    ctx.fillStyle = '#38e8ff';
    ctx.fillRect(11, 5, 7, 2);
    ctx.fillStyle = '#38f297';
    ctx.fillRect(11, 8, 9, 2);
    // Monitor stand
    ctx.fillStyle = '#475569';
    ctx.fillRect(14, 13, 4, 2);
    // Mini keyboard
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(10, 16, 12, 3);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(11, 17, 10, 1);
  });

  const rack = makeTileCanvas((ctx) => {
    ctx.drawImage(floor, 0, 0);

    // Tall server / database cabinet frame
    ctx.fillStyle = '#141923';
    ctx.fillRect(3, 1, 26, 30);

    ctx.fillStyle = '#2a3447';
    ctx.fillRect(5, 3, 22, 26);

    // Top bevel
    ctx.fillStyle = '#475673';
    ctx.fillRect(5, 3, 22, 3);

    // Blade shelves
    for (let y = 7; y <= 23; y += 6) {
      ctx.fillStyle = '#18202e';
      ctx.fillRect(7, y, 18, 4);
      ctx.fillStyle = '#33415c';
      ctx.fillRect(8, y + 1, 10, 2);
    }

    // Bottom vents
    ctx.fillStyle = '#0d111a';
    ctx.fillRect(7, 26, 18, 2);
  });

  const plant = makeTileCanvas((ctx) => {
    ctx.drawImage(floor, 0, 0);

    // Terracotta pot & shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.fillRect(7, 26, 18, 4);

    ctx.fillStyle = '#4a2511';
    ctx.fillRect(9, 19, 14, 10);
    ctx.fillStyle = '#c45b2c';
    ctx.fillRect(10, 20, 12, 8);
    ctx.fillStyle = '#de7645';
    ctx.fillRect(9, 18, 14, 3);

    // Lush FireRed pixel foliage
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
    // Classic Pokémon FireRed red exit mat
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

/**
 * Draws animated server rack LEDs so rack tiles pulse like live hardware.
 */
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

/**
 * Draws an animated, glowing Vulnerable Endpoint floor zone + crisp badge.
 */
function renderEndpointZone(ctx, endpoint, time, isScanned) {
  const x = endpoint.col * TILE_SIZE;
  const y = endpoint.row * TILE_SIZE;

  // Quantized GBA-style pulse (0..1)
  const pulse = 0.5 + 0.5 * Math.sin(time * 0.0055 + endpoint.col);
  const stepPulse = Math.round(pulse * 4) / 4;

  // Soft animated glow halo spilling slightly beyond the tile
  ctx.fillStyle = `${endpoint.glowRgba}${(0.12 + stepPulse * 0.16).toFixed(2)})`;
  ctx.fillRect(x - 2, y - 2, TILE_SIZE + 4, TILE_SIZE + 4);

  // Dark metallic pad frame
  ctx.fillStyle = '#121826';
  ctx.fillRect(x + 2, y + 2, TILE_SIZE - 4, TILE_SIZE - 4);

  // Inner glowing circuit plate
  ctx.fillStyle = `${endpoint.glowRgba}${(0.22 + stepPulse * 0.25).toFixed(2)})`;
  ctx.fillRect(x + 4, y + 4, TILE_SIZE - 8, TILE_SIZE - 8);

  // Animated corner scanner brackets
  const inset = stepPulse > 0.5 ? 2 : 3;
  ctx.fillStyle = endpoint.primaryColor;
  // Top-left
  ctx.fillRect(x + inset, y + inset, 6, 2);
  ctx.fillRect(x + inset, y + inset, 2, 6);
  // Top-right
  ctx.fillRect(x + TILE_SIZE - inset - 6, y + inset, 6, 2);
  ctx.fillRect(x + TILE_SIZE - inset - 2, y + inset, 2, 6);
  // Bottom-left
  ctx.fillRect(x + inset, y + TILE_SIZE - inset - 2, 6, 2);
  ctx.fillRect(x + inset, y + TILE_SIZE - inset - 6, 2, 6);
  // Bottom-right
  ctx.fillRect(x + TILE_SIZE - inset - 6, y + TILE_SIZE - inset - 2, 6, 2);
  ctx.fillRect(x + TILE_SIZE - inset - 2, y + TILE_SIZE - inset - 6, 2, 6);

  // Moving horizontal scanline across the pad
  const scanOffset = Math.floor(((time * 0.025 + endpoint.col * 7) % 20));
  ctx.fillStyle = `${endpoint.glowRgba}0.55)`;
  ctx.fillRect(x + 6, y + 6 + scanOffset, TILE_SIZE - 12, 2);

  // Distinct crisp pixel icon inside the endpoint
  ctx.fillStyle = '#f8fafc';
  if (endpoint.icon === 'lock') {
    // Padlock icon
    ctx.fillRect(x + 13, y + 9, 6, 2);
    ctx.fillRect(x + 12, y + 11, 2, 3);
    ctx.fillRect(x + 18, y + 11, 2, 3);
    ctx.fillStyle = endpoint.primaryColor;
    ctx.fillRect(x + 11, y + 14, 10, 8);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x + 15, y + 16, 2, 4);
  } else if (endpoint.icon === 'api') {
    // API braces / node icon
    ctx.fillStyle = endpoint.primaryColor;
    ctx.fillRect(x + 10, y + 10, 3, 10);
    ctx.fillRect(x + 9, y + 14, 2, 2);
    ctx.fillRect(x + 19, y + 10, 3, 10);
    ctx.fillRect(x + 21, y + 14, 2, 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 15, y + 12, 2, 2);
    ctx.fillRect(x + 15, y + 16, 2, 2);
  } else {
    // Database stacked cylinder icon
    ctx.fillStyle = endpoint.primaryColor;
    ctx.fillRect(x + 10, y + 9, 12, 3);
    ctx.fillRect(x + 10, y + 14, 12, 3);
    ctx.fillRect(x + 10, y + 19, 12, 3);
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(x + 12, y + 10, 3, 1);
    ctx.fillRect(x + 12, y + 15, 3, 1);
    ctx.fillRect(x + 12, y + 20, 3, 1);
  }

  // Tiny GBA nameplate badge directly below the tile for readability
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

/**
 * Renders the full 20x15 Startup HQ map and animated Vulnerable Endpoint zones.
 */
export function renderMap(ctx, time, scannedIds = new Set()) {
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

  // Draw all 3 glowing animated endpoint zones on top of the floor layer
  for (const endpoint of ENDPOINTS) {
    renderEndpointZone(ctx, endpoint, time, scannedIds.has(endpoint.id));
  }
}
