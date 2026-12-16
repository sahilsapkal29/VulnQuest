"""Extract Gym Leaders Vikram, Maya, and Marcus sprites from their raw sheets.

Reads:
- assets/sprites/raw/vikram_sheet_raw.png
- assets/sprites/raw/maya_sheet_raw.png
- assets/sprites/raw/marcus_sheet_raw.png

Produces crisp nearest-neighbor transparent PNGs in assets/sprites/:
- <name>_battle.png         (96x96)  Center-left standing battle pose
- <name>_battle_command.png (96x96)  Far bottom-right pointing/commanding pose
- <name>_portrait.png       (48x48)  Top-middle neutral face portrait
- <name>_portrait_alert.png (48x48)  Top-middle "!" shocked face portrait
- <name>_overworld.png      (64x32)  2-frame front-facing chibi idle strip (two 32x32 cells)
"""

from __future__ import annotations

from collections import deque
from pathlib import Path
from PIL import Image


PROJECT_ROOT = Path(__file__).resolve().parent.parent
RAW_DIR = PROJECT_ROOT / "assets" / "sprites" / "raw"
OUT_DIR = PROJECT_ROOT / "assets" / "sprites"

LEADER_SPECS = {
    "vikram": {
        "raw": RAW_DIR / "vikram_sheet_raw.png",
        "battle": (548, 324, 852, 918),
        "command": (2220, 1069, 2480, 1532),
        "portrait": (548, 85, 735, 275),
        "portrait_alert": (1205, 85, 1416, 275),
        "chibi_0": (940, 350, 1038, 500),
        "chibi_1": (1085, 350, 1182, 498),
    },
    "maya": {
        "raw": RAW_DIR / "maya_sheet_raw.png",
        "battle": (553, 340, 852, 918),
        "command": (2218, 1077, 2482, 1529),
        "portrait": (574, 90, 738, 272),
        "portrait_alert": (1225, 85, 1410, 272),
        "chibi_0": (940, 352, 1040, 500),
        "chibi_1": (1085, 352, 1182, 500),
    },
    "marcus": {
        "raw": RAW_DIR / "marcus_sheet_raw.png",
        "battle": (524, 332, 855, 920),
        "command": (2221, 1068, 2486, 1530),
        "portrait": (532, 82, 745, 275),
        "portrait_alert": (1195, 82, 1408, 275),
        "chibi_0": (940, 352, 1040, 500),
        "chibi_1": (1085, 348, 1182, 500),
    },
}


def is_outer_white(r: int, g: int, b: int, a: int) -> bool:
    """True for transparent pixels or neutral white outer background."""
    if a <= 32:
        return True
    return r >= 238 and g >= 238 and b >= 238 and (max(r, g, b) - min(r, g, b)) <= 18


def remove_white_bg_border_flood(region: Image.Image) -> Image.Image:
    """Remove outer white background via border flood-fill, preserving inner highlights."""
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

    # Clear faint semi-transparent white anti-aliasing halo bordering transparent pixels
    for _ in range(2):
        to_clear: list[tuple[int, int]] = []
        for y in range(height):
            for x in range(width):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                if a < 180 and min(r, g, b) >= 195:
                    for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                        if 0 <= nx < width and 0 <= ny < height and px[nx, ny][3] == 0:
                            to_clear.append((x, y))
                            break
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    # Crisp binary alpha edge for pixel art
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
    """Tightly crop non-transparent pixels, nearest-neighbor scale into square, and align."""
    bbox = rgba.getbbox()
    if bbox is None:
        return Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))

    cropped = rgba.crop(bbox)
    cw, ch = cropped.size
    avail = max(1, target_size - padding * 2)
    scale = scale_override if scale_override is not None else avail / max(cw, ch)
    if scale_override is not None and (cw * scale > avail or ch * scale > avail):
        scale = min(scale, avail / max(cw, ch))

    nw = max(1, min(target_size, round(cw * scale)))
    nh = max(1, min(target_size, round(ch * scale)))
    resized = cropped.resize((nw, nh), Image.Resampling.NEAREST)

    canvas = Image.new("RGBA", (target_size, target_size), (0, 0, 0, 0))
    offset_x = (target_size - nw) // 2
    offset_y = (target_size - nh) if bottom_align else (target_size - nh) // 2
    canvas.paste(resized, (offset_x, offset_y), resized)
    return canvas


def extract_region(img: Image.Image, box: tuple[int, int, int, int]) -> Image.Image:
    """Crop box safely and strip outer white background."""
    clamp_box = (
        max(0, box[0]),
        max(0, box[1]),
        min(img.width, box[2]),
        min(img.height, box[3]),
    )
    return remove_white_bg_border_flood(img.crop(clamp_box))


def box_dims(rgba: Image.Image) -> tuple[int, int]:
    box = rgba.getbbox()
    if not box:
        return (1, 1)
    return (max(1, box[2] - box[0]), max(1, box[3] - box[1]))


def extract_leader(name: str, spec: dict[str, object]) -> None:
    raw_path = Path(spec["raw"])
    if not raw_path.exists():
        raise FileNotFoundError(f"Missing raw sheet for {name}: {raw_path}")

    with Image.open(raw_path) as raw:
        battle = extract_region(raw, spec["battle"])
        command = extract_region(raw, spec["command"])
        portrait = extract_region(raw, spec["portrait"])
        portrait_alert = extract_region(raw, spec["portrait_alert"])
        chibi_0 = extract_region(raw, spec["chibi_0"])
        chibi_1 = extract_region(raw, spec["chibi_1"])

    # Fit both battle and command sprites cleanly into 96x96 so neither shrinks on pose swap
    fit_to_square(battle, 96, bottom_align=True, padding=2).save(
        OUT_DIR / f"{name}_battle.png", format="PNG"
    )
    fit_to_square(command, 96, bottom_align=True, padding=2).save(
        OUT_DIR / f"{name}_battle_command.png", format="PNG"
    )

    # Portraits normalized cleanly to 48x48
    p0_w, p0_h = box_dims(portrait)
    p1_w, p1_h = box_dims(portrait_alert)
    portrait_scale = 44 / max(p0_w, p0_h, p1_w, p1_h)

    fit_to_square(portrait, 48, bottom_align=True, padding=2, scale_override=portrait_scale).save(
        OUT_DIR / f"{name}_portrait.png", format="PNG"
    )
    fit_to_square(portrait_alert, 48, bottom_align=True, padding=2, scale_override=portrait_scale).save(
        OUT_DIR / f"{name}_portrait_alert.png", format="PNG"
    )

    # 2-frame front-facing idle strip normalized to two 32x32 cells (64x32 total)
    c0_w, c0_h = box_dims(chibi_0)
    c1_w, c1_h = box_dims(chibi_1)
    chibi_scale = 30 / max(c0_w, c0_h, c1_w, c1_h)

    cell0 = fit_to_square(chibi_0, 32, bottom_align=True, padding=1, scale_override=chibi_scale)
    cell1 = fit_to_square(chibi_1, 32, bottom_align=True, padding=1, scale_override=chibi_scale)
    strip = Image.new("RGBA", (64, 32), (0, 0, 0, 0))
    strip.paste(cell0, (0, 0), cell0)
    strip.paste(cell1, (32, 0), cell1)
    strip.save(OUT_DIR / f"{name}_overworld.png", format="PNG")


def main() -> int:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    for name, spec in LEADER_SPECS.items():
        extract_leader(name, spec)
        print(f"Extracted {name} sprites to {OUT_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
