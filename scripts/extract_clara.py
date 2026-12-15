"""Extract Gym Leader Clara sprites from assets/sprites/raw/clara_sheet_raw.png.

Produces crisp nearest-neighbor transparent PNGs in assets/sprites/:
- clara_battle.png         (96x96)  Center-left standing battle pose with tablet
- clara_battle_command.png (96x96)  Bottom-right pointing/commanding pose
- clara_portrait.png       (48x48)  Top-middle neutral face portrait
- clara_portrait_alert.png (48x48)  Top-middle "!" shocked face portrait
- clara_overworld.png      (64x128) 4-direction x 2-frame chibi idle sheet (down, up, right, left; 32x32 cells)
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
from PIL import Image


PROJECT_ROOT = Path(__file__).resolve().parent.parent
RAW_PATH = PROJECT_ROOT / "assets" / "sprites" / "raw" / "clara_sheet_raw.png"
OUT_DIR = PROJECT_ROOT / "assets" / "sprites"


def is_outer_white(r: int, g: int, b: int, a: int) -> bool:
    """True for already-transparent pixels or solid/near-white background pixels."""
    if a <= 32:
        return True
    return r >= 235 and g >= 235 and b >= 235


def remove_white_bg_border_flood(region: Image.Image) -> Image.Image:
    """Remove outer white background via border flood-fill, keeping inner highlights intact."""
    rgba = region.convert("RGBA")
    width, height = rgba.size
    px = rgba.load()

    visited = [[False] * width for _ in range(height)]
    queue: deque[tuple[int, int]] = deque()

    for x in range(width):
        for y in (0, height - 1):
            r, g, b, a = px[x, y]
            if not visited[y][x] and is_outer_white(r, g, b, a):
                visited[y][x] = True
                queue.append((x, y))

    for y in range(height):
        for x in (0, width - 1):
            r, g, b, a = px[x, y]
            if not visited[y][x] and is_outer_white(r, g, b, a):
                visited[y][x] = True
                queue.append((x, y))

    while queue:
        cx, cy = queue.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < width and 0 <= ny < height and not visited[ny][nx]:
                r, g, b, a = px[nx, ny]
                if is_outer_white(r, g, b, a):
                    visited[ny][nx] = True
                    queue.append((nx, ny))

    # Clean faint semi-transparent white fringe adjacent to transparent background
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

    # Snap remaining edge alpha crisply for nearest-neighbor resizing
    for y in range(height):
        for x in range(width):
            r, g, b, a = px[x, y]
            if a < 96:
                px[x, y] = (0, 0, 0, 0)
            else:
                px[x, y] = (r, g, b, 255)

    return rgba


def fit_to_square(
    rgba: Image.Image,
    target_size: int,
    *,
    bottom_align: bool = True,
    padding: int = 2,
    scale_override: float | None = None,
) -> Image.Image:
    """Crop tightly, scale nearest-neighbor into target_size x target_size, and align."""
    bbox = rgba.getbbox()
    if bbox is None:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))

    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    avail = max(1, target_size - padding * 2)
    scale = scale_override if scale_override is not None else avail / max(cw, ch)

    nw = max(1, min(target_size, round(cw * scale)))
    nh = max(1, min(target_size, round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.NEAREST)

    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    offset_x = (target_size - nw) // 2
    offset_y = (target_size - nh) if bottom_align else (target_size - nh) // 2
    canvas.paste(resized, (offset_x, offset_y), resized)
    return canvas


def extract_region(img: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """Crop an exact region and clean its outer background."""
    clamp_box = (
        max(0, box[0]),
        max(0, box[1]),
        min(img.width, box[2]),
        min(img.height, box[3]),
    )
    return remove_white_bg_border_flood(img.crop(clamp_box))


def main() -> int:
    if not RAW_PATH.exists():
        print(f"Missing raw Clara sheet: {RAW_PATH}")
        return 1

    OUT_DIR.mkdir(parents=True, exist_ok=True)

    with Image.open(RAW_PATH) as raw:
        # Exact sprite bounding boxes from clara_sheet_raw.png (1536x1024)
        battle_standing = extract_region(raw, (321, 194, 518, 564))
        battle_command = extract_region(raw, (1365, 641, 1524, 943))
        portrait_neutral = extract_region(raw, (317, 47, 452, 167))
        portrait_alert = extract_region(raw, (735, 47, 869, 167))

        # 4-direction (down, up, right, left) x 2-frame chibi grid cells
        overworld_rows = [
            (
                extract_region(raw, (574, 209, 640, 305)),
                extract_region(raw, (663, 209, 729, 305)),
            ),
            (
                extract_region(raw, (574, 309, 640, 402)),
                extract_region(raw, (663, 309, 729, 402)),
            ),
            (
                extract_region(raw, (742, 409, 812, 501)),
                extract_region(raw, (663, 409, 729, 501)),
            ),
            (
                extract_region(raw, (574, 504, 640, 590)),
                extract_region(raw, (742, 504, 812, 590)),
            ),
        ]

    # Normalize both battle sprites with shared proportional scale into 96x96
    b0_box = battle_standing.getbbox()
    b1_box = battle_command.getbbox()
    b0_h = (b0_box[3] - b0_box[1]) if b0_box else 1
    b1_h = (b1_box[3] - b1_box[1]) if b1_box else 1
    battle_scale = (96 - 4) / max(b0_h, b1_h)

    fit_to_square(battle_standing, 96, bottom_align=True, padding=2, scale_override=battle_scale).save(
        OUT_DIR / "clara_battle.png", format="PNG"
    )
    fit_to_square(battle_command, 96, bottom_align=True, padding=2, scale_override=battle_scale).save(
        OUT_DIR / "clara_battle_command.png", format="PNG"
    )

    # Portraits normalized to 48x48
    fit_to_square(portrait_neutral, 48, bottom_align=True, padding=2).save(
        OUT_DIR / "clara_portrait.png", format="PNG"
    )
    fit_to_square(portrait_alert, 48, bottom_align=True, padding=2).save(
        OUT_DIR / "clara_portrait_alert.png", format="PNG"
    )

    # 4-direction x 2-frame sheet normalized into 32x32 cells (64x128 total)
    max_dims = []
    for f0, f1 in overworld_rows:
        for frame in (f0, f1):
            box = frame.getbbox()
            if box:
                max_dims.append(max(box[2] - box[0], box[3] - box[1]))
    chibi_scale = 30 / max(max_dims or [1])

    sheet = Image.new("RGBA", (64, 128), (0, 0, 0, 0))
    for row_idx, (f0, f1) in enumerate(overworld_rows):
        cell0 = fit_to_square(f0, 32, bottom_align=True, padding=1, scale_override=chibi_scale)
        cell1 = fit_to_square(f1, 32, bottom_align=True, padding=1, scale_override=chibi_scale)
        sheet.paste(cell0, (0, row_idx * 32), cell0)
        sheet.paste(cell1, (32, row_idx * 32), cell1)
    sheet.save(OUT_DIR / "clara_overworld.png", format="PNG")

    print("Extracted Clara sprites to", OUT_DIR)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
