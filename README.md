# 👶 Diaper Rush: Code Brown! 3D - Standalone Game

Hyper-casual 3D Web Game built with React, Three.js, Tailwind CSS, and Web Audio API.

## 🚀 Instant Netlify Deployment Instructions

### Method 1: Netlify Drop (Instant Drag & Drop - No Code Required)
1. Extract this ZIP archive on your computer.
2. Open terminal in the extracted folder and run:
   ```bash
   npm install
   npm run build
   ```
3. Go to [Netlify Drop](https://app.netlify.com/drop) in your browser.
4. Drag and drop the generated `dist` folder directly onto the Netlify Drop area.
5. Your game will be live instantly with a shareable URL!

### Method 2: Git Repository Deployment (Automatic CI/CD)
1. Push this extracted directory to a new GitHub / GitLab repository.
2. Log in to [Netlify](https://netlify.com) and click **"Add new site" -> "Import an existing project"**.
3. Choose your GitHub repository.
4. Netlify will auto-detect settings from `netlify.toml`:
   - Build command: `npm run build`
   - Publish directory: `dist`
5. Click **Deploy Site**!

## 🎮 How to Play
- **Touch / Mouse**: Tap or click anywhere on the nursery floor to throw clean diapers towards leaking/crying babies.
- **Goal**: Change diapers before the overhead Leak Meter reaches 100% to avoid a Code Brown explosion!

## 🤖 AI Systems

Both systems live in `src/ai/` (TypeScript, dependency-free) and are wired into
`src/components/GameCanvas3D.tsx`. They implement exactly what the AIClub
"Innovation in AIction" submission PDF promises — nothing more.

### 1. Adaptive AI — Dynamic Difficulty Adjustment

| PDF claim | Implementation |
|---|---|
| "mengatur kecepatan merangkak ... dari pola main pemain" | `DdaController` scales `crawlSpeedMin`/`crawlSpeedMax` (×0.80–1.35) from the skill rating; the per-hit speed-up cap is DDA-adjusted |
| "laju isi popok" | Leak rate = `baseLeakSpeed * (1 + t * difficultyRamp) * dda.leakMultiplier` (×0.70–1.40), layered on the existing ramp |
| "frekuensi spawn" | Power-up spawn interval, 10–28s: skilled players wait longer, struggling players get help sooner (the game has a single baby by design, so there is no baby-spawn interval to tune) |
| "akurasi tap, streak, waktu reaksi" | `PlayerModel` tracks tap accuracy (hit radius vs bullseye), current/best streak, and reaction time (leak ≥ 75% "at risk" → successful tap), all EMA-smoothed |
| "selalu menantang tanpa membuat frustrasi" | Frustration guard: explosions inside a 30s window rubber-band difficulty back down; every parameter has hard caps; changes slew gradually (max 0.08/s), never sudden jumps |

Live readout: a small `AI Lv X · <label> NN%` line under the score, plus the active
power-up. The player model resets on "Play Again" but is kept on revive, so the
frustration guard can help right after a blow-up.

### 2. Generative Content — seeded procedural generation (client-side)

Honest framing: this is the game's "generative AI" — **seeded procedural
content generation running fully client-side. No LLM, no server model, no API
key, zero cost.** A fresh random seed every session produces a new baby
variant, level theme, and power-up rolls; the same seed reproduces the same
session (reproducible for testing).

**A session is generated fresh on mount AND on every full restart
("Play Again" / "Start")** — the first version only generated it once per
mount, so Play Again always showed the same baby and theme. A revive keeps
the same session (the same game continues).

Visible signals, so the change is unmissable: the baby's name on a tag above
its head, a two-tone spot under the baby (outfit color ring + skin-tone
center), the accessory rendered on top of the billboard sprite, a colored
ground tint + border frame for the theme, and a `🍼 name · 🎨 theme` chip in
the HUD. (The sprite's material color is the leak-warning signal, so the skin
tone is not tinted onto the sprite itself.)

| PDF claim | Implementation |
|---|---|
| "varian bayi" | `generateBabyVariant`: name, skin tone, outfit color, accessory (bow/cap/headband/beanie), size, crawl style (steady/zippy/wanderer) — applied as a name tag above the baby, a two-tone outfit/skin spot under the baby, sprite scale, a 3D accessory mesh rendered on top of the sprite, and wander cadence |
| "tema level" | `generateTheme`: 6 named palettes/moods (Sunset Nursery, Ocean Calm, …) applied to the ground tint, the playfield border frame, the toy/ball colors, and the HUD chip |
| "power-up" | Rarity-weighted rolls — Slow-Mo 🐢 (common), Double Points ⭐ (common), Shield 🛡️ (rare), Wide Wipe 🧼 (epic) — spawned as tappable orbs with real effects (leak ×0.5, score ×2, absorb one explosion, instant clean +150) |

### First-open hook (attract mode)

The game must hook in the first 3 seconds — before the player reads anything.

- **Attract mode.** The main game loop also runs in `MainMenu`: the baby crawls, the leak meter rises, and a ghost player throws a diaper just before Code Brown (leak >= 85%). The menu overlay is a transparent gradient (no blur), so the live scene is visible behind the title. The page opens mid-crisis: leak starts at 78%, so the first ghost save lands within ~2s.
- **Menu crisis line.** The menu shows the live leak % next to the baby's name: `⚠️ {baby} udah {pct}% penuh — SELAMATKAN DIA!` (leak >= 75%), otherwise `🍼 {baby} lagi merangkak — siap-siap ganti popok!`
- **Dominant START.** One huge pulsing button (`🍼 MAIN — 1 TAP AJA`, amber gradient + ring + glow); the info box is shrunk and the exit action is demoted to a small text link.

Safety guards (attract mode must never disturb real play):

- Explosion → Game Over is Playing-only; in the menu the leak is hard-capped (safety reset at 97%).
- Ghost hits run through the same flight-arrival logic (leak reset, particles, camera shake) but never overwrite the real high score (high-score write is Playing-only) and never play sound (no user gesture yet in the menu).
- Starting a game resets everything (`resetGameRef(false)`): leak 0, score 0, player model reset, mid-air ghost diapers removed.

## Ghost-hand tutorial (first seconds of a run)

- A pulsing amber ring on the floor follows the baby + a `👆 TAP BAYINYA!` hint at the top — the player learns the loop by seeing it, not by reading instructions.
- If the player hasn't tapped by ~1.5s, one ghost diaper demonstrates the loop (a normal scoring hit — the standard hyper-casual demo, worth a free ~+300).
- The tutorial ends on the first real tap or after 5s. A fresh run always shows it again; a revive never restarts it.

## How to test

```bash
npm install
npm run test:ai   # DDA math + generator: 32 checks, no framework needed
npm run build     # must pass cleanly (Netlify builds with this)
npm run dev       # play: watch the AI Lv line rise as you hit streaks,
                  # and ease back down after explosions; hit Play Again and
                  # the baby name, spot colors, accessory, and theme change
```

Branch: `fix/session-variants-visible` — merging to `main` deploys to
diaperrushgame.netlify.app via `netlify.toml` auto-build.
