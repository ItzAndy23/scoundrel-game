# Scoundrel

A polished, accessible, mobile-first browser port of **Scoundrel**, the solo
dungeon-crawl card game designed by Zach Gage and Kurt Bieg, played with a
single standard deck of cards. Pure HTML/CSS/JavaScript — no frameworks, no
build step, no dependencies. Open `index.html` and play.

## Game overview

You descend through a dungeon deck, room by room, managing three resources:

- **Health** (max 20) — reach 0 and the run ends.
- **Weapon** (♦ 2–10) — reduces the damage a monster deals, and can defeat
  monsters outright.
- **Potions** (♥ 2–10) — heal you, but only the first one you drink in a
  room does anything.

You win by clearing the entire dungeon deck. You lose if your health hits 0.

**Scoring:**

- **Win** → score = remaining health.
- **Loss** → score = −(total value of monsters still sitting in the deck
  and current room).

## Rules

### The deck

A standard 52-card deck is trimmed down to 44 cards before shuffling:

| Cards | Suits | Ranks | Role |
|---|---|---|---|
| 26 | ♣ ♠ | 2–10, J=11, Q=12, K=13, A=14 | Monsters |
| 9 | ♦ | 2–10 | Weapons |
| 9 | ♥ | 2–10 | Potions |

Jokers, red face cards (J/Q/K ♥♦), and red aces (A♥/A♦) are removed
entirely. The remaining 44 are shuffled with a seeded
[Fisher–Yates shuffle](https://en.wikipedia.org/wiki/Fisher%E2%80%93Yates_shuffle).

### Rooms

Each room shows 4 cards. Every room, you choose to:

- **Avoid** — send all 4 cards to the bottom of the deck, in order, and draw
  a fresh room. You can't avoid two rooms in a row, and once you've resolved
  a card from the current room you're committed to facing it.
- **Face** — resolve any 3 of the 4 cards, in whatever order you like. The
  card you leave behind carries forward as the first card of the next room,
  which is then topped back up to 4.

Once the deck itself runs dry, that safety net disappears: whatever's left
in the room must be fully resolved, with no avoiding and nothing carried
over — it's the last stretch of the dungeon.

### Resolving a card

- **♦ Weapon** — equips immediately. Your previous weapon *and every
  monster stacked on it* are discarded, and the new weapon starts with a
  clean slate (no monsters defeated yet).
- **♥ Potion** — heals you by its printed value, capped at 20 HP. Only the
  *first* potion resolved in a room has any effect; every later potion that
  room is discarded for nothing.
  > Example: you resolve ♥8 then later ♥5 in the same room. The ♥8 heals 8
  > HP; the ♥5 does nothing.
- **♣/♠ Monster** — fight it bare-handed (take full damage) or, if your
  weapon is eligible, swing your weapon instead (damage = monster value −
  weapon value, minimum 0). If that damage is 0, the monster is defeated and
  stacks on the weapon, updating its "last defeated" value.

### The non-increasing weapon rule

A weapon can only be swung at a monster whose value is **≤ the value of the
last monster it defeated**. Once "blooded" on a monster, it can only step
down or hold steady from there — never back up to something bigger.

> **Worked example.** You equip ♦6 (last defeated: none yet).
> 1. Fight ♠5 with the weapon → 5 ≤ (no threshold yet), damage 0, defeated.
>    Last defeated becomes **5**.
> 2. ♠8 appears. 8 > 5 → the weapon is *ineligible*. You must fight
>    bare-handed for 8 damage, or equip a new weapon.
> 3. ♠4 appears instead. 4 ≤ 5 → eligible, damage 0, defeated. Last
>    defeated steps down to **4**.
>
> A fresh weapon's first fight has no threshold, so it can attempt any
> monster — but if the weapon's value is lower than that monster's, you
> still take the difference in damage and the monster is *not* defeated
> (nothing stacks, the weapon stays fresh).

## How to run the project

No build step, no server, no dependencies. Either:

- Double-click `index.html`, **or**
- From this folder, run any static file server, e.g. `python3 -m http.server`
  and open the printed `localhost` URL.

The game persists to `localStorage`, so refreshing the page resumes an
in-progress run. **New Game** starts a fresh shuffle; **Restart** re-deals
the *current* seed from scratch (handy for retrying a run you know went
wrong). A hidden **Debug panel** at the bottom of the page (collapsed by
default) shows the active seed and the next few cards in the deck.

## File responsibilities

```
index.html        Page structure: HUD, room grid, action log, dialogs, controls.
css/styles.css     Theme variables, responsive layout, card/HUD styling,
                   flip + micro-interaction animations, focus styles,
                   prefers-reduced-motion overrides.
js/deck.js         Card model, dungeon-deck construction, seedable RNG
                   (Mulberry32), Fisher–Yates shuffle.
js/state.js        The game engine: state shape, room drawing, avoid/face
                   logic, card resolution (weapon/potion/monster), the
                   non-increasing weapon rule, win/loss detection, scoring.
js/storage.js      localStorage read/write/clear for save persistence.
js/render.js       All DOM rendering: HUD, room grid with flip-in
                   animation, action log, debug panel, and the
                   choice/help/end dialogs.
js/main.js         Wires DOM events to the engine and renderer; owns the
                   single mutable "current game" reference.
```

Each JS file attaches its exports to a shared `window.Scoundrel` namespace
(`Scoundrel.Deck`, `Scoundrel.State`, `Scoundrel.Storage`, `Scoundrel.Render`)
via plain `<script>` tags — no module bundler, no `import`/`export`, so it
works straight off the filesystem in every browser.

## Accessibility

- Every room card is a real `<button>`, so the whole game is keyboard
  operable (Tab + Enter/Space) with no custom key handling required.
- Visible `:focus-visible` rings throughout.
- The action log is an ARIA `role="log"` live region — screen readers hear
  each event as it happens.
- The health meter exposes `role="img"` with `aria-valuenow/min/max`.
- Dialogs use the native `<dialog>` element (`showModal()`), which gives
  correct modal semantics, focus handling, and Escape-to-close for free.
- `prefers-reduced-motion: reduce` collapses all transitions/animations to
  near-zero duration.
