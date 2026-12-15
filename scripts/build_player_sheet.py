"""Build a 4x3 (96x128) GBA player walk sprite sheet from raw sprites.

Processes assets/sprites/raw/player_walk_raw.png:
1. Removes outer white / semi-transparent background via border flood-fill
   (preserving white highlights inside character eyes and hoodie details).
2. Auto-detects the 15 character sprites left-to-right (indices 0..14) by
   scanning contiguous opaque column spans (ignoring tiny stray specks).
3. Normalizes and bottom-centers selected frames onto crisp 32x32 cells using
   nearest-neighbor scaling, assembling a 96x128 sprite sheet:
     Row 0 (down):  frames 0 (idle), 1 (step1), 14 (step2)
     Row 1 (up):    frames 8 (idle), 9 (step1), horizontally flipped 8 (step2)
     Row 2 (right): frames 2 (idle), 3 (step1), 4 (step2)
     Row 3 (left):  horizontally flipped copies of Row 2 (frames 2, 3, 4)
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
from PIL import Image


PROJECT_ROOT = Path(__file__).resolve().parent.parent
RAW_PATH = PROJECT_ROOT / "assets" / "sprites" / "raw" / "player_walk_raw.png"
OUT_PATH = PROJECT_ROOT / "assets" / "sprites" / "player_sheet.png"

CELL_SIZE = 32
COLS = 3
ROWS = 4


def is_outer_bg(r: int, g: int, b: int, a: int) -> bool:
    """True for transparent or solid/near-white background pixels."""
    if a <= 32:
        return True
    return r >= 235 and g >= 235 and b >= 235


def remove_outer_white_bg(img: Image.Image) -> Image.Image:
    """Flood-fill from borders to remove outer white background while preserving inner whites."""
    rgba = img.convert("RGBA")
    width, height = rgba.size
    px = rgba.load()

    visited = [[False] * width for _ in range(height)]
    queue: deque[tuple[int, int]] = deque()

    for x in range(width):
        for y in (0, height - 1):
            r, g, b, a = px[x, y]
            if not visited[y][x] and is_outer_bg(r, g, b, a):
                visited[y][x] = True
                queue.append((x, y))

    for y in range(height):
        for x in (0, width - 1):
            r, g, b, a = px[x, y]
            if not visited[y][x] and is_outer_bg(r, g, b, a):
                visited[y][x] = True
                queue.append((x, y))

    while queue:
        cx, cy = queue.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < width and 0 <= ny < height and not visited[ny][nx]:
                r, g, b, a = px[nx, ny]
                if is_outer_bg(r, g, b, a):
                    visited[ny][nx] = True
                    queue.append((nx, ny))

    # Strip faint anti-aliased bright fringe touching transparent pixels
    for _ in range(2):
        to_clear: list[tuple[int, int]] = []
        for y in range(height):
            for x in range(width):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if a < 180 and min(r, g, b) >= 190:
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                        if 0 <= nx < width and 0 <= ny < height and px[nx, ny][3] == 0:
                            to_clear.append((x, y))
                            break
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    return rgba


def detect_sprites(rgba: Image.Image) -> list[Image.Image]:
    """Detect the 15 sprite crops left-to-right using column occupancy."""
    width, height = rgba.size
    px = rgba.load()

    col_occupied = [
        any(px[x, y][3] >= 96 for y in range(height))
        for x in range(width)
    ]

    spans: list[tuple[int, int]] = []
    in_span = False
    start_x = 0
    for x, occ in enumerate(col_occupied):
        if occ and not in_span:
            in_span = True
            start_x = x
        elif not occ and in_span:
            in_span = False
            if x - start_x >= 20:
                spans.append((start_x, x - 1))
    if in_span and width - start_x >= 20:
        spans.append((start_x, width - 1))

    sprites: list[Image.Image] = []
    for x0, x1 in spans:
        ys = [
            y
            for y in range(height)
            for x in range(x0, x1 + 1)
            if px[x, y][3] >= 96
        ]
        if not ys:
            continue
        y0, y1 = min(ys), max(ys)
        crop = rgba.crop((x0, y0, x1 + 1, y1 + 1))

        # Snap alpha crisply so final nearest-neighbor cells have clean edges
        cpx = crop.load()
        cw, ch = crop.size
        for cy in range(ch):
            for cx in range(cw):
                r, g, b, a = cpx[cx, cy]
                if a < 96:
                    cpx[cx, cy] = (0, 0, 0, 0)
                else:
                    cpx[cx, cy] = (r, g, b, 255)
        sprites.append(crop)

    return sprites


def normalize_cell(sprite: Image.Image, target_scale: float) -> Image.Image:
    """Nearest-neighbor scale and bottom-center a sprite into a 32x32 transparent cell."""
    sw, sh = sprite.size
    nw = max(1, min(CELL_SIZE, round(sw * target_scale)))
    nh = max(1, min(CELL_SIZE, round(sh * target_scale)))
    resized = sprite.resize((nw, nh), Image.Resampling.NEAREST)

    cell = Image.new("RGBA", (CELL_SIZE, CELL_SIZE), (0, 0, 0, 0))
    offset_x = (CELL_SIZE - nw) // 2
    offset_y = CELL_SIZE - nh
    cell.paste(resized, (offset_x, offset_y), resized)
    return cell


def build_sheet() -> int:
    if not RAW_PATH.exists():
        print(f"Missing raw sprite sheet: {RAW_PATH}")
        return 1

    with Image.open(RAW_PATH) as raw_img:
        cleaned = remove_outer_white_bg(raw_img)
        sprites = detect_sprites(cleaned)

    if len(sprites) != 15:
        print(f"Expected 15 sprites, detected {len(sprites)}")
        return 1

    selected_indices = [0, 1, 14, 8, 9, 2, 3, 4]
    max_dim = max(max(sprites[i].size) for i in selected_indices)
    target_scale = CELL_SIZE / max_dim

    def cell(idx: int, flip_x: bool = False) -> Image.Image:
        c = normalize_cell(sprites[idx], target_scale)
        return c.transpose(Image.Transpose.FLIP_LEFT_RIGHT) if flip_x else c

    rows = [
        # Row 0 (down): frames 0 (idle), 1 (step1), 14 (step2)
        [cell(0), cell(1), cell(14)],
        # Row 1 (up): frames 8 (idle), 9 (step1), horizontally flipped 8 (step2)
        [cell(8), cell(9), cell(8, flip_x=True)],
        # Row 2 (right): frames 2 (idle), 3 (step1), 4 (step2)
        [cell(2), cell(3), cell(4)],
        # Row 3 (left): horizontally flipped copies of Row 2
        [cell(2, flip_x=True), cell(3, flip_x=True), cell(4, flip_x=True)],
    ]

    sheet = Image.new("RGBA", (CELL_SIZE * COLS, CELL_SIZE * ROWS), (0, 0, 0, 0))
    for r_idx, row_cells in enumerate(rows):
        for c_idx, tile in enumerate(row_cells):
            sheet.paste(tile, (c_idx * CELL_SIZE, r_idx * CELL_SIZE), tile)

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    sheet.save(OUT_PATH, format="PNG")
    print(f"Detected {len(sprites)} sprites; saved {sheet.size} sprite sheet to {OUT_PATH}")
    return 0


if __name__ == "__main__":
    raise SystemExit(build_sheet())
