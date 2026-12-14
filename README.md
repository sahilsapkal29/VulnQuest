# VulnQuest — FireRed Edition

A retro Game Boy Advance (Pokémon FireRed-style) 2D cybersecurity VAPT RPG built with vanilla HTML5 Canvas, CSS, and ES Modules—zero external frameworks or audio dependencies.

## Features
- **Retro GBA Handheld Viewport:** Centered `640x480` pixel-art viewport (`image-rendering: pixelated`) inside a dark GBA bezel with a start screen (`VULNQUEST — FireRed Edition`), top HUD Badge Case, and FireRed-style dialogue box.
- **Startup HQ Overworld:** `20x15` (`32x32` px tiles) office map with solid desks, server racks, potted plants, 3 glowing Vulnerable Endpoint zones (`Login Terminal`, `API Server`, `Database Rack`), and 4 sequential Gym Portals (`G1`–`G4`).
- **Turn-Based VAPT Combat:**
  - Lower enemy **Verification Bar** (`100% → 0%`) using `Recon Scan`, `Burp Intercept`, `Fuzz Payload`, and stage-unlocked **Artifact Moves** (`[5]`).
  - Keep your **WAF Alert Meter** (`0% → 100%`) under `100%`; hitting `100%` blocks your IP and ends the battle.
  - Use **Throw PoC Ball** to capture vulnerabilities (capture chance scales up as Verification drops, reaching `100%` at `0%` Verification).
- **4 Multi-Stage Gym Leaders & `wafRule` Mechanics:**
  1. **Gym 1 — Clara (`E-Commerce Portal`, `Sanitizer Badge`)**: `Reflected XSS → IDOR → Negacart` | **`Rate-Limit Shield`** (repeating the same offensive move consecutively halves damage and adds `+18%` WAF burst penalty).
  2. **Gym 2 — Vikram (`FinTech API`, `Token Badge`)**: `Mass Assignment → Weak JWT → Chronosplit` | **`Signature Guard`** (flags noisy/fuzz moves and blocks reusing them until tactics switch via `Burp Intercept` or Artifact Move).
  3. **Gym 3 — Maya (`Cloud IAM`, `Metadata Badge`)**: `Public S3 → SSRF to IMDS → Passwraith` | **`GuardDuty Watchtower`** (noisy moves mark your session, leaking `+8%` passive WAF per turn until cleared via `Burp Intercept` or Artifact Move).
  4. **Gym 4 — Marcus (`Active Directory`, `Domain Admin Badge`)**: `LLMNR Poisoning → Kerberoasting → Goldsync` | **`Persistent SIEM`** (WAF Alert persists across all 3 stages with `+5%` SIEM correlation on stage advance).
- **VulnDex & Auto-Save:** Caught bugs unlock OWASP category, PoC summary, and remediation telemetry in the **VulnDex** modal (`V` key or HUD button). Progress (VulnDex entries, earned badges, scanned endpoints, position, and mute state) auto-saves to `localStorage` (`vulnquest_save_v1`).
- **Procedural 8-Bit Web Audio (`engine/audio.js`):** Synthesizes footsteps, encounter alarm, super-effective hits, WAF warnings, PoC capture chimes, and Gym victory fanfares using the browser Web Audio API.

## Controls

| Action | Keys / Input |
| :--- | :--- |
| Start Game | `Enter`, `Space`, or click Start Screen |
| Move (Overworld) | `W A S D` or `Arrow Keys` |
| Interact / Challenge / Advance | `Space`, `Enter`, or click dialogue/button |
| Select Battle Move | `1`–`5`, `W A S D` / `Arrow Keys` + `Space`/`Enter`, or click |
| Toggle VulnDex | `V` or HUD **VULNDEX** button |
| Toggle Audio Mute | `M` or HUD **SFX: ON / OFF** button |
| Erase Saved Progress | HUD **Reset Save** button (with confirmation prompt) |

## Project Structure

```text
VulnQuest/
├── index.html
├── style.css
├── main.js
├── README.md
├── assets/
│   └── sprites/
│       ├── raw/                   # Original #FF00FF magenta raw sprites
│       └── *.png                  # Processed transparent 64x64 & 32x32 PNGs
├── data/
│   ├── vulnerabilities.json       # 5 starter OWASP bugs for wild encounters & VulnDex
│   └── bosses.json                # 4 multi-stage Gym Leaders & wafRule configs
├── engine/
│   ├── audio.js                   # Web Audio API 8-bit GBA sound effects
│   ├── battle.js                  # Multi-stage battle renderer & VAPT combat engine
│   └── map.js                     # 20x15 Startup HQ tilemap, portals, & sprite renderer
└── scripts/
    └── process_sprites.py         # Pillow script: #FF00FF chroma-key & nearest resize
```

## Running Locally

Serve the directory over HTTP (required for ES Modules and `fetch()` of JSON data):

```bash
python -m http.server 4173 --bind 127.0.0.1
```

Then open `http://127.0.0.1:4173/` in any modern desktop browser.

### Reprocessing Sprites (Optional)

Requires Python 3 with Pillow (`pip install pillow`):

```bash
python scripts/process_sprites.py
```
