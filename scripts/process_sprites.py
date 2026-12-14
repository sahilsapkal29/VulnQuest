"""Process raw GBA sprites from assets/sprites/raw/ into transparent PNGs.

- Removes flat #FF00FF magenta backgrounds (including enclosed pockets and
  anti-aliased magenta fringe pixels around outlines).
- Crops and pads each sprite into a centered square frame.
- Nearest-neighbor resizes trainers and monsters to 64x64, and badges to 32x32.
- Writes transparent RGBA PNGs into assets/sprites/.
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
from PIL import Image


PROJECT_ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = PROJECT_ROOT / "assets" / "sprites" / "raw"
OUT_DIR = PROJECT_ROOT / "assets" / "sprites"

SUPPORTED_EXTS = {".png", ".jpg", ".jpeg", ".webp"}


def is_outer_magenta(r: int, g: int, b: int) -> bool:
    """True for flat or JPEG-compressed #FF00FF magenta background pixels."""
    return r >= 150 and b >= 150 and g <= 115 and (min(r, b) - g) >= 55 and abs(r - b) <= 75


def is_strict_magenta(r: int, g: int, b: int) -> bool:
    """True for strong interior #FF00FF holes (e.g., gaps inside wire mesh/limbs)."""
    return r >= 185 and b >= 185 and g <= 95 and (min(r, b) - g) >= 95 and abs(r - b) <= 60


def remove_magenta_background(img: Image.Image) -> Image.Image:
    """Flood-fill outer magenta, clear enclosed pockets, and despell fringe pixels."""
    rgba = img.convert("RGBA")
    width, height = rgba.size
    px = rgba.load()

    bg_mask = [[False] * width for _ in range(height)]
    queue: deque[tuple[int, int]] = deque()

    # Seed flood-fill from image border pixels
    for x in range(width):
        for y in (0, height - 1):
            r, g, b, _ = px[x, y]
            if is_outer_magenta(r, g, b) and not bg_mask[y][x]:
                bg_mask[y][x] = True
                queue.append((x, y))

    for y in range(height):
        for x in (0, width - 1):
            r, g, b, _ = px[x, y]
            if is_outer_magenta(r, g, b) and not bg_mask[y][x]:
                bg_mask[y][x] = True
                queue.append((x, y))

    # Also seed strong interior magenta pockets
    for y in range(height):
        for x in range(width):
            r, g, b, _ = px[x, y]
            if not bg_mask[y][x] and is_strict_magenta(r, g, b):
                bg_mask[y][x] = True
                queue.append((x, y))

    # Expand through connected magenta regions
    while queue:
        cx, cy = queue.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < width and 0 <= ny < height and not bg_mask[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_outer_magenta(r, g, b):
                    bg_mask[ny][nx] = True
                    queue.append((nx, ny))

    # Clear background pixels
    for y in range(height):
        for x in range(width):
            if bg_mask[y][x]:
                px[x, y] = (0, 0, 0, 0)

    # Clean up 1-2px JPEG magenta fringe adjacent to transparent pixels
    for _ in range(2):
        to_clear: list[tuple[int, int]] = []
        to_darken: list[tuple[int, int, tuple[int, int, int, int]]] = []
        for y in range(height):
            for x in range(width):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                has_trans_neighbor = False
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    if 0 <= nx < width and 0 <= ny < height and px[nx, ny][3] == 0:
                        has_trans_neighbor = True
                        break
                if not has_trans_neighbor:
                    continue

                magenta_dominance = min(r, b) - g
                if magenta_dominance >= 42 and abs(r - b) <= 75:
                    if r >= 155 and b >= 155:
                        to_clear.append((x, y))
                    else:
                        # Dark anti-aliased outline pixel tinted magenta -> shift to dark ink
                        new_r = min(r, g + 12)
                        new_b = min(b, g + 18)
                        to_darken.append((x, y, (new_r, g, new_b, 255)))

        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)
        for x, y, val in to_darken:
            px[x, y] = val

    return rgba


def fit_square_and_resize(rgba: Image.Image, target_size: int) -> Image.Image:
    """Crop tightly around opaque sprite pixels, center in a square, and nearest-resize."""
    bbox = rgba.getbbox()
    if bbox is None:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))

    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    side = max(cw, ch)
    pad = max(2, round(side * 0.04))
    square_side = side + pad * 2

    square = Image.new("RGBA", (square_side, square_side), (0, 0, 0, 0))
    offset_x = (square_side - cw) // 2
    offset_y = square_side - ch - pad  # Bottom-align characters/monsters cleanly
    if target_size <= 32:
        # Center badges vertically and horizontally
        offset_y = (square_side - ch) // 2

    square.paste(cropped, (offset_x, offset_y))
    return square.resize((target_size, target_size), Image.Resampling.NEAREST)


def get_target_size(stem: str) -> int:
    """Badges resize to 32x32; trainers and monsters resize to 64x64."""
    return 32 if stem.startswith("badge_") else 64


def process_all() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if not RAW_DIR.exists():
        print(f"Raw directory does not exist: {RAW_DIR}")
        return 1

    raw_files = sorted(
        p for p in RAW_DIR.iterdir() if p.is_file() and p.suffix.lower() in SUPPORTED_EXTS
    )
    if not raw_files:
        print(f"No raw sprites found in {RAW_DIR}")
        return 1

    for raw_path in raw_files:
        target_size = get_target_size(raw_path.stem)
        with Image.open(raw_path) as img:
            cleaned = remove_magenta_background(img)
            resized = fit_square_and_resize(cleaned, target_size)
            out_path = OUT_DIR / f"{raw_path.stem}.png"
            resized.save(out_path, format="PNG")
            print(f"Processed {raw_path.name} -> {out_path.name} ({target_size}x{target_size})")

    return 0


if __name__ == "__main__":
    raise SystemExit(process_all())
