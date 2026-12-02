# Notice Exorcist: design system (F1)

The source of truth for every visual value in `apps/web`. If a value is not here, do not invent one; add it here first.

## 1. Principles

1. **A finance product that happens to be haunted.** It should read like current fintech or document-review work (refs 02, 04, 05). The haunting shows up in five places only: the **séance** canvas (3.2) while anything is haunted, the **glow** on uncertain lines (and the possessed line, 3.1), the **fog** over the page and the document while anything is unverified, the **exorcism** when the reply is approved, and the **copy** in headings and notice-level states. It must read as haunted at a glance (F15, F17), from the effects, never from props.
2. **One thing first.** Every screen opens with a title, a status, or the one primary action. Nothing comes before them.
3. **Numbers are the heroes, and every number names its source.** Figures are large, tabular, and always tagged `stated`, `computed` or `tariff` (`no-model-math.md`). A number with no source is never drawn.
4. **Calm is the goal.** Verifying a line removes colour. A finished notice is mostly white and grey.
5. **Nothing leaves without approval.** The export control looks and is disabled until the user approves the exact text (`approval-gate.md`).

**Spooky budget. These are allowed:**
- the séance (3.2): a deep ink-violet canvas with a violet glow while a screen is haunted; the paper, cards and panels turn into ink surfaces with a violet glow edge (F18), and the room lights up again when the reply is approved
- glow, fog and the "calming" transition
- the haunt layer (3.1): page mist, the first-load veil, the document aura, the possessed line (flicker, afterimage, ember wisp), materialising recomputed figures, and the fog lifting on approval
- the exorcism moment (3.3, F22): on approval the notice's lines verify one by one under clearing fog, red wax seals stamp onto the disagreeing lines, and a small paper ghost peels out of the notice carrying the difference and floats away while the room lights
- a small ghost glyph in the logo and the empty-state visual (it may float and blink)
- the words *haunted*, *at peace*, *exorcise* in page titles, notice-level pills and empty states

**Never:**
- pure-black (`#000`) or orange pages, bats, drips, cobwebs or decorative display fonts. The séance canvas is a cool ink-violet, and orange appears only as the status glow of a disagreeing line.
- spooky words on line-level, calculation or legal text. Those stay literal ("Disagrees", "Mismatch", "Not legal advice").

**Conflicts with `.kiro/steering` (the hard rules win):**
- `design-spooky.md` says the accent is "used for the glow". Here the accent is only for links, selection, focus and charts. Glows on lines, pills and the paper use the **status** hues. The one exception is the séance atmosphere (3.2): the violet glow on the canvas, the glow edge round each séance surface, the halo round the primary pill and the hero ghost. It never touches a line, a status pill or a figure.
- `design-spooky.md` lists 5 pill states. This system has 7: it adds `needs-confirmation` and `unsupported`.
- `approval-gate.md` says approval is an "Approve button click". Here it is an **explicit approval checkbox-card** labelled "I approve this exact draft". It is unchecked by default and bound to the content hash. It counts as the explicit user action, and the gate's server rules still apply in full.

## 2. Tokens

### 2.1 Colour (contrast ratios are WCAG 2.x, computed)

| Token | Value | Use | Contrast |
|---|---|---|---|
| `canvas` | `#eef0f4` | page background, never a card | - |
| `surface` | `#ffffff` | floating cards, document paper, panels | - |
| `surface-muted` | `#f6f7f9` | wells inside a surface: formula block, table header, row hover | - |
| `line` | `#e6e8ee` | hairline dividers **inside** a surface only | - |
| `ink` | `#14161c` | primary text, primary pill fill | 18.1 on white |
| `ink-hover` | `#2a2d36` | primary pill hover | - |
| `text-secondary` | `#4a5060` | body copy, labels | 8.1 white / 7.1 canvas |
| `text-muted` | `#646a79` | captions, timestamps, meta | 5.4 white / 4.7 canvas |
| `disabled-bg` / `disabled-fg` | `#e6e8ee` / `#8a90a0` | disabled controls (exempt from AA; always paired with muted helper text) | - |
| `dropzone-edge` | `#c9cdd6` | the 1.5px dashed edge of the upload dropzone | - |
| **`accent`** | `#5b3df5` ("séance violet") | links, selection, focus ring, chart series, citation chips | 6.1 white / 5.4 canvas; white on accent 6.1 |
| `accent-700` | `#4527d6` | link hover / pressed | - |
| `accent-200` | `#cfc6ff` | second chart series, selected-row edge | - |
| `accent-50` | `#f1eeff` | selected-row fill, citation chip fill | - |

**Status hues.** These are not accents. Each has `-fg` (text/icon), `-bg` (pill/row tint), `-edge` (3px bar, ≥3:1 on white) and `-glow` (decorative shadow).

| Status | Meaning | fg | bg | edge | glow | fg on bg |
|---|---|---|---|---|---|---|
| `haunt` (disagrees) | notice ≠ recomputation | `#b4350a` | `#fff1ea` | `#e8590c` (3.6) | `rgba(232,89,12,.30)` | 5.5 |
| `unverified` | not yet checked against the engine/tariff | `#8a5300` | `#fff6e0` | `#b87d00` (3.5) | `rgba(245,179,0,.28)` | 5.9 |
| `calm` (verified/approved) | stated = computed | `#15693d` | `#e8f6ee` | `#2f9e5e` (3.4) | `rgba(47,158,94,.22)` | 6.0 |
| `confirm` (needs confirmation) | low-confidence read; user must confirm | `#1f5296` | `#e8f0fc` | `#3b7ddd` (4.1) | none | 6.8 |
| `unsupported` | fee type the engine can't check (e.g. AD/CVD) | `#4a5060` | `#eceef3` | `#8a90a0` dashed (3.2) | none | 6.9 |
| `draft` | reply not approved | `#4a5060` | `#eceef3` | - | none | 6.9 |

**Haunt layer** (3.1). Decorative only, never behind text in a way that lowers contrast, never the accent.

| Token | Value | Use |
|---|---|---|
| `mist-veil` | `rgba(255,255,255,.78)` | page mist wisps and the first-load veil. Lighter than `canvas`, so text on the canvas only gains contrast |
| `mist-shade` | `rgba(84,94,128,.10)` | cool shade in the outer gutters, ≥1280px only (no text there) |
| `aura-haunt` | `rgba(232,89,12,.18)` | ember aura around a document with a disagreeing line |
| `aura-unverified` | `rgba(245,179,0,.18)` | amber aura around a document with only unverified lines |
| `ghost-haunt` | `rgba(232,89,12,.45)` | the afterimage on a possessed (stated) figure |

**Séance** (3.2, F17, F18). Used only while a screen is haunted. Each one stands in for the light token named in its row, on the canvas **and inside every surface**: since F18 the surfaces are dark ink surfaces too. Only ink fills (the primary pill, the toast, a ticked approval box) keep `ink`. *Fogged* is the worst case behind canvas text: `seance-glow` and both mist layers at full strength over `seance-canvas`. *Fogged surface* is the worst case behind text on the paper: `seance-fog` twice (both fog gradients where they meet) over `seance-surface`.

| Token | Value | Stands in for | Contrast |
|---|---|---|---|
| `seance-canvas` | `#0d0b18` | `canvas` (deep ink-violet, not black) | - |
| `seance-surface` | `#17132b` | `surface`: every card, the paper, the side panel, the drawer, popovers, inputs and the secondary pill (an ink surface, lifted off the canvas) | - |
| `seance-ink` | `#f3f0ff` | `ink` as text: titles, figures, the logo, row labels | 17.4 canvas / 9.9 fogged / 16.1 surface / 11.1 fogged surface |
| `seance-text-secondary` | `#cfcae6` | `text-secondary` | 12.3 canvas / 7.0 fogged / 11.4 surface / 7.8 fogged surface |
| `seance-text-muted` | `#b0aacb` | `text-muted` | 8.8 canvas / 5.0 fogged / 8.1 surface / 5.6 fogged surface |
| `seance-accent` | `#b3a6ff` | `accent`: links, citation text and the focus ring | 9.1 canvas / 5.2 fogged / 8.4 surface / 5.8 fogged surface |
| `seance-accent-hover` | `#d8d1ff` | `accent-700` (on the dark, hover goes lighter) | - |
| `seance-accent-50` | `#2b2350` | `accent-50`: citation chips, USITC chips, a targeted source row | seance-accent 6.7 on it |
| `seance-surface-muted` | `#211c36` | `surface-muted`: provenance chips, wells, row hover | text-secondary 10.3 on it |
| `seance-line` | `#2b2545` | `line` | - |
| `seance-disabled-bg` / `seance-disabled-fg` | `#231e38` / `#8f89ab` | disabled controls (exempt from AA, paired with muted helper text) | - |
| `seance-dropzone-edge` | `#4d4670` | `dropzone-edge` | - |
| `seance-fog` | `rgba(124,112,196,.16)` | the grey fog over the paper (3) goes violet | - |
| `seance-surface-edge` | `rgba(179,166,255,.16)` | the 1px violet edge of every séance surface | - |
| `seance-surface-glow` | `rgba(91,61,245,.24)` | the soft violet glow round every séance surface | - |
| `seance-glow` | `rgba(91,61,245,.20)` | the violet glow on the canvas (the accent hue, as atmosphere) | - |
| `seance-mist` | `rgba(124,112,196,.18)` | `mist-veil`: the page mist goes violet | - |
| `seance-veil` | `rgba(13,11,24,.94)` | `mist-veil` for the first-load veil: the page emerges from the dark | - |
| `seance-aura-haunt` | `rgba(232,89,12,.32)` | `aura-haunt`: the paper burns brighter on the dark | - |
| `seance-glow-haunt` | `rgba(232,89,12,.42)` | `glow-haunt`: the possessed line's halo | - |
| `seance-halo` | `rgba(91,61,245,.55)` | violet halo of the primary pill and the hero ghost | - |
| `seance-edge` | `rgba(179,166,255,.34)` | 1px edge of the near-black pill, so it reads on the dark | - |

**Séance shadows** (F18). On the dark the cool drop shadows of 2.2 vanish, so each séance surface gets a violet glow edge instead: a faint top highlight, the 1px `seance-surface-edge`, a soft `seance-surface-glow` and a deep shadow below.
- `seance-shadow-float`: `inset 0 1px 0 rgba(255,255,255,.04), 0 0 0 1px var(--seance-surface-edge), 0 0 40px -12px var(--seance-surface-glow), 0 16px 32px -16px rgba(4,3,12,.8)`
- `seance-shadow-raised`: `inset 0 1px 0 rgba(255,255,255,.05), 0 0 0 1px var(--seance-surface-edge), 0 0 56px -12px var(--seance-surface-glow), 0 24px 48px -20px rgba(4,3,12,.85)`
- `seance-shadow-overlay`: `0 0 0 1px var(--seance-surface-edge), 0 0 64px -8px var(--seance-surface-glow), 0 32px 80px -16px rgba(4,3,12,.9)`

**Séance status hues** (F18). Inside an ink surface the status tints go dark and their words go light, so a row, a pill or a callout reads like the rest of the room. Each `seance-<status>-fg` / `-bg` stands in for `<status>-fg` / `-bg`. The 3px edges and the glows keep their 2.1 values.

| Status | fg | bg | fg on bg | seance-ink on bg | edge on surface |
|---|---|---|---|---|---|
| `seance-haunt` | `#ffb18f` | `#3a1d24` | 8.6 | 13.6 | 5.0 |
| `seance-unverified` | `#f5c86b` | `#33281c` | 9.1 | 12.8 | 5.1 |
| `seance-calm` | `#7fd8a6` | `#15291f` | 9.0 | 13.7 | 5.3 |
| `seance-confirm` | `#a3c4ff` | `#172540` | 8.7 | 13.6 | 4.4 |
| `seance-unsupported` | `#c9c4de` | `#241f38` | 9.4 | 14.1 | 5.6 |

**How this fits "one accent".**
- Violet is the only colour that means "you can act on this or it is selected". Status hues appear **only** as pills, row tints, 3px edges, glows and status icons.
- A status hue is never on a link, a button, a chart series or the focus ring.
- Buttons are ink, white or ghost. Never green or orange (unlike ref 05's coloured CTAs).
- Status is never colour alone: every tint comes with a label and an icon (`!` haunt, `?` unverified, `✓` calm, `◐` confirm, `⊘` unsupported).

### 2.2 Radius, shadow, spacing, motion

- **Radius:** `xs 6` (inner chips) · `sm 10` (inputs, rows) · `md 14` (wells, dropzone) · `lg 18` (**all floating surfaces**) · `xl 24` (drawer, mobile sheet, app frame) · `pill 9999`.
- **Shadows** (cool ink, never pure black):
  - `float`: `0 1px 2px rgba(20,22,28,.04), 0 8px 24px -6px rgba(20,22,28,.08)`. Every card on the canvas.
  - `raised`: `0 2px 4px rgba(20,22,28,.05), 0 16px 40px -12px rgba(20,22,28,.14)`. Hover, sticky panel.
  - `overlay`: `0 24px 64px -16px rgba(20,22,28,.28)`. Drawer, sheet, toast, popover.
  - `pill`: `inset 0 1px 0 rgba(255,255,255,.10), 0 6px 16px -6px rgba(20,22,28,.45)`. Primary pill.
- **Spacing** (4px base): `1=4 2=8 3=12 4=16 5=20 6=24 8=32 10=40 12=48 16=64 20=80`.
  - Card padding: 24 desktop, 20 phone.
  - Between cards: 24 / 16.
  - **Between sections: 48 desktop, 32 phone.**
  - Page gutter: 32 / 16. Max content width: 1200.
- **Breakpoints:** phone `<768`, tablet `768–1023` (side panel becomes a drawer), desktop `≥1024`.
- **Motion:**
  - easings: `ease-out cubic-bezier(.2,.8,.2,1)`, `ease-in-out cubic-bezier(.65,0,.35,1)`
  - durations: `fast 120ms` (hover), `base 200ms` (state), `slow 320ms` (drawer/sheet), `calm 900ms`, `pulse-haunt 2.4s`, `pulse-unverified 3.6s`, `fog-drift 40s`
  - haunt layer (3.1): `veil-lift 1.6s` ease-out (once, first load), `mist-manifest 2.4s` (once), `mist-drift 70s` / `90s`, `flicker 1.4s` (once, then the pulse), `materialize 360ms` after `120ms`, `aura 2.4s`, `afterimage 3.2s`, `wisp 5.6s`, `ghost-bob 6s`, `ghost-blink 7s`, `exorcise 1.2s` (fog lifts) and `exorcise-ring 900ms`
  - the exorcism moment (3.3): `stagger 260ms` per line, `line 900ms`, fog clear 700ms, settle 620ms, check 420ms, seal stamp 560ms, burn 900ms, ghost 1.8s (peel 500ms)

### 2.3 Type

- **Families** (Google Fonts via `next/font/google`): **Geist** for UI and numbers. **Geist Mono** for HTS codes, entry numbers, formulas, rate text and content hashes.
- **Fallbacks:** `ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif` and `ui-monospace, "SF Mono", Menlo, monospace`.
- **Money and figures:** always `font-variant-numeric: tabular-nums` (class `num`).
  - Money is always shown to 2 decimals with `$` and comma grouping.
  - Negatives use a true minus `−`.
  - Rate text is quoted verbatim from the tariff (e.g. `6.5%`, `Free`, `2.4¢/kg + 5%`) and never reformatted.

| Role | Desktop size/line, weight, tracking | Phone |
|---|---|---|
| `display` (amount at stake, hero) | 56/60, 600, -0.03em | 40/44 |
| `title` (page h1) | 32/38, 600, -0.02em | 28/34 |
| `heading` (card/section) | 20/28, 600, -0.01em | 18/26 |
| `number-lg` (figure tiles) | 36/40, 600, -0.02em, tnum | 32/36 |
| `number` (rows, panel) | 17/24, 600, tnum | 17/24 |
| `body` | 15/24, 400 (500 for emphasis) | **16/24** (avoids iOS zoom) |
| `caption` | 13/18, 500, `text-muted` | 13/18 |
| `label` (micro, ref 03) | 11/16, 600, +0.06em, uppercase, `text-muted` | same |
| `mono` | 13/20, Geist Mono 500, tnum | 14/20 |

### 2.4 Drop-in code

```css
/* app/globals.css: also valid as a Tailwind v4 @theme block */
:root {
  --color-canvas:#eef0f4; --color-surface:#fff; --color-surface-muted:#f6f7f9; --color-line:#e6e8ee;
  --color-ink:#14161c; --color-ink-hover:#2a2d36; --color-text-secondary:#4a5060; --color-text-muted:#646a79;
  --color-disabled-bg:#e6e8ee; --color-disabled-fg:#8a90a0; --color-dropzone-edge:#c9cdd6;
  --color-accent:#5b3df5; --color-accent-700:#4527d6; --color-accent-200:#cfc6ff; --color-accent-50:#f1eeff;
  --color-haunt-fg:#b4350a; --color-haunt-bg:#fff1ea; --color-haunt-edge:#e8590c; --glow-haunt:rgba(232,89,12,.30);
  --color-unverified-fg:#8a5300; --color-unverified-bg:#fff6e0; --color-unverified-edge:#b87d00; --glow-unverified:rgba(245,179,0,.28);
  --color-calm-fg:#15693d; --color-calm-bg:#e8f6ee; --color-calm-edge:#2f9e5e; --glow-calm:rgba(47,158,94,.22);
  --color-confirm-fg:#1f5296; --color-confirm-bg:#e8f0fc; --color-confirm-edge:#3b7ddd;
  --color-unsupported-fg:#4a5060; --color-unsupported-bg:#eceef3; --color-unsupported-edge:#8a90a0;
  --radius-xs:6px; --radius-sm:10px; --radius-md:14px; --radius-lg:18px; --radius-xl:24px;
  --shadow-float:0 1px 2px rgba(20,22,28,.04),0 8px 24px -6px rgba(20,22,28,.08);
  --shadow-raised:0 2px 4px rgba(20,22,28,.05),0 16px 40px -12px rgba(20,22,28,.14);
  --shadow-overlay:0 24px 64px -16px rgba(20,22,28,.28);
  --shadow-pill:inset 0 1px 0 rgba(255,255,255,.10),0 6px 16px -6px rgba(20,22,28,.45);
  --ease-out:cubic-bezier(.2,.8,.2,1); --ease-in-out:cubic-bezier(.65,0,.35,1);
  --mist-veil:rgba(255,255,255,.78); --mist-shade:rgba(84,94,128,.10);
  --aura-haunt:rgba(232,89,12,.18); --aura-unverified:rgba(245,179,0,.18); --ghost-haunt:rgba(232,89,12,.45);
  /* The séance, 3.2: only swapped in while a screen is haunted */
  --seance-canvas:#0d0b18; --seance-ink:#f3f0ff; --seance-text-secondary:#cfcae6; --seance-text-muted:#b0aacb;
  --seance-accent:#b3a6ff; --seance-accent-hover:#d8d1ff; --seance-surface-muted:#211c36; --seance-line:#2b2545;
  --seance-disabled-bg:#231e38; --seance-disabled-fg:#8f89ab;
  --seance-glow:rgba(91,61,245,.20); --seance-mist:rgba(124,112,196,.18); --seance-veil:rgba(13,11,24,.94);
  --seance-aura-haunt:rgba(232,89,12,.32); --seance-glow-haunt:rgba(232,89,12,.42);
  --seance-halo:rgba(91,61,245,.55); --seance-edge:rgba(179,166,255,.34);
  /* F18: the surfaces go dark too */
  --seance-surface:#17132b; --seance-accent-50:#2b2350; --seance-dropzone-edge:#4d4670; --seance-fog:rgba(124,112,196,.16);
  --seance-surface-edge:rgba(179,166,255,.16); --seance-surface-glow:rgba(91,61,245,.24);
  --seance-shadow-float:inset 0 1px 0 rgba(255,255,255,.04),0 0 0 1px var(--seance-surface-edge),0 0 40px -12px var(--seance-surface-glow),0 16px 32px -16px rgba(4,3,12,.8);
  --seance-shadow-raised:inset 0 1px 0 rgba(255,255,255,.05),0 0 0 1px var(--seance-surface-edge),0 0 56px -12px var(--seance-surface-glow),0 24px 48px -20px rgba(4,3,12,.85);
  --seance-shadow-overlay:0 0 0 1px var(--seance-surface-edge),0 0 64px -8px var(--seance-surface-glow),0 32px 80px -16px rgba(4,3,12,.9);
  --seance-haunt-fg:#ffb18f; --seance-haunt-bg:#3a1d24; --seance-unverified-fg:#f5c86b; --seance-unverified-bg:#33281c;
  --seance-calm-fg:#7fd8a6; --seance-calm-bg:#15291f; --seance-confirm-fg:#a3c4ff; --seance-confirm-bg:#172540;
  --seance-unsupported-fg:#c9c4de; --seance-unsupported-bg:#241f38;
}
body { background:var(--color-canvas); color:var(--color-ink); font-family:var(--font-geist),ui-sans-serif,system-ui,sans-serif; }
.num { font-variant-numeric:tabular-nums; }
:focus-visible { outline:2px solid var(--color-accent); outline-offset:2px; } /* the outline follows each control's own radius */
```

```ts
// tailwind.config.ts (v3). In v4 the CSS block above generates the same utilities.
const v = (n: string) => `var(--${n})`;
export default { theme: { extend: {
  colors: {
    canvas: v('color-canvas'), surface: { DEFAULT: v('color-surface'), muted: v('color-surface-muted') },
    line: v('color-line'), ink: { DEFAULT: v('color-ink'), hover: v('color-ink-hover') },
    'text-secondary': v('color-text-secondary'), 'text-muted': v('color-text-muted'),
    accent: { DEFAULT: v('color-accent'), 700: v('color-accent-700'), 200: v('color-accent-200'), 50: v('color-accent-50') },
    ...Object.fromEntries(['haunt','unverified','calm','confirm','unsupported'].map(s =>
      [s, { fg: v(`color-${s}-fg`), bg: v(`color-${s}-bg`), edge: v(`color-${s}-edge`) }])),
  },
  borderRadius: { xs:'6px', sm:'10px', md:'14px', lg:'18px', xl:'24px' },
  boxShadow: { float: v('shadow-float'), raised: v('shadow-raised'), overlay: v('shadow-overlay'), pill: v('shadow-pill') },
  fontFamily: { sans: ['var(--font-geist)','ui-sans-serif','system-ui'], mono: ['var(--font-geist-mono)','ui-monospace'] },
  fontSize: {
    display: ['56px', { lineHeight:'60px', letterSpacing:'-0.03em', fontWeight:'600' }],
    title:   ['32px', { lineHeight:'38px', letterSpacing:'-0.02em', fontWeight:'600' }],
    heading: ['20px', { lineHeight:'28px', letterSpacing:'-0.01em', fontWeight:'600' }],
    'number-lg': ['36px', { lineHeight:'40px', letterSpacing:'-0.02em', fontWeight:'600' }],
    number:  ['17px', { lineHeight:'24px', fontWeight:'600' }],
    body:    ['15px', { lineHeight:'24px' }], caption: ['13px', { lineHeight:'18px', fontWeight:'500' }],
    label:   ['11px', { lineHeight:'16px', letterSpacing:'0.06em', fontWeight:'600' }],
    mono:    ['13px', { lineHeight:'20px', fontWeight:'500' }],
  },
  transitionTimingFunction: { out: 'cubic-bezier(.2,.8,.2,1)', 'in-out': 'cubic-bezier(.65,0,.35,1)' },
}}};
```

## 3. The haunted document

The notice is drawn as **paper**: a `surface` card, radius `lg`, shadow `float`, inner padding 32. Each extracted line is a row (min-height 56, radius `sm`, padding 12/16). A line's state comes from engine data, never from the model.

```css
.line            { position:relative; transition:background-color 300ms var(--ease-out), box-shadow 400ms var(--ease-out); }
.line::before    { content:""; position:absolute; inset:8px auto 8px 0; width:3px; border-radius:3px; background:transparent; }
.line[data-state=unverified] { background:var(--color-unverified-bg); animation:pulse-u 3.6s var(--ease-in-out) infinite alternate; }
.line[data-state=unverified]::before { background:var(--color-unverified-edge); }
.line[data-state=disagrees]  { background:var(--color-haunt-bg); animation:pulse-h 2.4s var(--ease-in-out) infinite alternate; }
.line[data-state=disagrees]::before  { background:var(--color-haunt-edge); }
@keyframes pulse-u { from { box-shadow:0 0 0 1px rgba(184,125,0,.18), 0 0 8px 0 var(--glow-unverified); }
                     to   { box-shadow:0 0 0 1px rgba(184,125,0,.30), 0 0 18px 2px var(--glow-unverified); } }
@keyframes pulse-h { from { box-shadow:0 0 0 1px rgba(232,89,12,.40), 0 0 14px 1px var(--glow-haunt); }
                     to   { box-shadow:0 0 0 2px rgba(232,89,12,.70), 0 0 32px 4px var(--glow-haunt); } }
```

- **Unverified** is soft and slow: an amber tint, a thin halo and a 3.6s breath, with a `? Unverified` pill.
- **Disagrees** is stronger and faster: an ember tint, a 2px ring that brightens to .70, a 32px halo and a 2.4s breath, with a `! Disagrees` pill. In the séance (3.2) the halo takes `seance-glow-haunt`, so it burns at .42. Its spread stays at 4px so the caption 16px above the first row keeps ≥4.5:1. The stated and computed figures are shown side by side on the row. The mismatch is never overwritten.
- **Needs confirmation:** blue tint, `◐ Confirm` pill, **no glow**. It is a question, not a ghost.
- **Unsupported:** dashed `unsupported-edge` bar, `⊘ Not checked` pill, no glow.
- **Wake-up:** on first render, glows start staggered 80ms per line, once.
- **Fog:** a pseudo-element over the paper.
  - Style: `radial-gradient(70% 50% at 20% 0%, rgba(138,144,160,.16), transparent 70%), radial-gradient(60% 40% at 90% 100%, rgba(138,144,160,.12), transparent 70%)`
  - It drifts 3% on `background-position` over 40s.
  - `opacity = 0.15 + 0.85 × (unverified + disagreeing) / total lines`, transitioned over 900ms.
  - It is neutral grey (never accent) and sits **behind** row text (`z-index` below rows), so it never lowers text contrast.
  - When all lines are calm, the fog is gone and the title pill reads `✓ At peace`.
- **Calming** (a line becomes verified):
  - 0ms: the pulse stops and the glow eases to `0 0 0 4px var(--glow-calm)` over 400ms. The tint crossfades to `calm-bg` over 300ms and the pill crossfades to `✓ Verified` over 200ms.
  - 1200ms: the tint and glow fade to transparent over 900ms. Only the small Verified pill remains.
- **Reduced motion** (`@media (prefers-reduced-motion: reduce)`):
  - All animations are `none` and transitions are 0ms.
  - The glow stays **static**: unverified is `0 0 0 1px` edge plus `0 0 12px var(--glow-unverified)`; disagrees is `0 0 0 2px` edge plus `0 0 28px 4px var(--glow-haunt)`.
  - Fog is static at its computed opacity. Calming is instant, straight to the final state.
  - Drawers and sheets appear without sliding.
- **AA:** every tinted row keeps `ink` text (≥15:1 on any status bg). Pill fg on bg is ≥5.5:1. Edges are ≥3:1 on white. Glows are decorative and never carry meaning alone.

### 3.1 The haunting, made visible (F15)

The AI jury called the first pass "deliberately subtle". These effects make inbox and notice read as haunted at a glance while the surfaces, the one accent and the one ink pill stay as they are.

- **Page mist** (`<Haunt level>`, `data-testid=haunt-fog`): a fixed layer at `z-index:-1`, behind every surface.
  - Two tiles of fractal-noise wisps (an inline SVG `feTurbulence`, stitched: A `baseFrequency .0042 .0085`, 4 octaves, 720px; B `.0065 .013`, 3 octaves, 560px), used as a mask over a `mist-veil` fill. A vertical mask makes them densest at the bottom (ground fog): A runs 100% → 80% at 40% → 45% at the top; B 100% → 65% at 35% → gone by 70%. Layer A drifts sideways over 70s, layer B the other way over 90s.
  - Its opacity is `0.4 + 0.6 × level`. The level is the notice's fog value (3) on the notice view; on the Inbox it is `inboxFog()`: `0.15 + 0.85 × (haunted + unverified notices) / notices`, `0.6` on the empty Inbox (its hero is the haunted specimen), and 0 when every notice is at peace. At level 0 the layer is not drawn.
  - At ≥1280px the outer gutters take a `mist-shade` gradient (9% each side). There is no text there.
  - **Manifest:** on mount the mist rolls in once: from opacity 0, 6% lower and scaled 1.08 to rest over 2.4s.
  - It is lighter than the canvas, so it never lowers text contrast.
- **First-load veil** (`data-testid=haunt-veil`, in the root layout, so it plays once per full load, not on client navigation): a full-screen `mist-veil` wash over the page at `z-index:40`, `pointer-events:none`. It parts from the centre outward at once (a radial mask, the clearing grows from −10% to 100%, ease-out) leaving noise wisps drifting in the clearing, and fades (opacity .96 → 0) over 1.6s. By 500ms it is under 0.4 opacity and the centre is clear, so a fast click can read the page. It never scales, so it never reaches past the viewport. Its resting state is hidden.
- **Document aura:** the paper (`data-aura`) radiates. `haunt` when any line disagrees: `0 0 0 1px rgba(232,89,12,.16), 0 0 64px 8px var(--aura-haunt)` breathing to `0 0 0 1px rgba(232,89,12,.26), 0 0 88px 16px var(--aura-haunt)` over 2.4s; `unverified` the same in amber over 3.6s; none otherwise. The specimen card on the empty Inbox carries the same aura.
- **Haunted notice marks:** the `! Haunted · n` pill glows (`0 0 0 1px rgba(232,89,12,.22), 0 0 14px var(--glow-haunt)`) on the 2.4s pulse, and a haunted Inbox row's kind icon takes `haunt-bg` / `haunt-fg` with the same glow. The word in the pill still carries the meaning.
- **The possessed line** (a disagreeing line):
  - **Flicker:** on first render its glow and tint flicker like a failing bulb for 1.4s (staggered 80ms per line, once), then hand over to `pulse-h`.
  - **Afterimage:** the stated figure (the wrong one) carries a drifting ghost double, a `text-shadow` of `ghost-haunt` that drifts over 3.2s: `3px -2px 6px var(--ghost-haunt), -2px 1px 0 rgba(20,22,28,.10)` to `-3px -3px 8px …, 2px 2px 0 …`. The glyphs themselves stay `ink`.
  - **Ember wisp:** a soft ember plume (`::after`, blurred radial `glow-haunt`, behind the row content) rises 20px from the row's top edge at most 0.5 opacity and fades, every 5.6s. It is kept that faint so the caption above the row stays ≥4.5:1 (measured from screenshots).
  - **Materialize:** the recomputed figure on the line, and the Recomputed and Difference tiles, appear out of the fog once: from opacity 0, `blur(6px)` and 4px low, over 360ms after 120ms, so they are fully readable by 480ms; the flicker carries on around them. The figure is in the DOM from the start; only its look animates.
- **The exorcism** (Exorcise screen): the page mist sits at level 0.6 while the reply is a draft. When the approval is ticked and the server accepts it, a calm ring goes out once from the checkbox-card over 900ms (a `box-shadow`, so it never changes layout, from a `2px calm-edge` ring to a 28px spread of `glow-calm`, fading to 0) and the ritual plays on the notice (3.3). Since F22 the layer takes `data-exorcised` when the ritual's ghost lets go of the paper (`leaving`), not at the tick: then the mist lifts 12% and fades to 0 over 1.2s. With reduced motion it is at once. Unticking brings the mist back.
- **Ghost glyph:** the ghost inside the glyph bobs 2px over 6s and blinks (eyes scale to .1 for 120ms) every 7s.
- **Reduced motion:** everything above is still, nothing is removed except motion.
  - The veil is hidden and nothing manifests or materialises: every layer is at its resting state from the first frame.
  - Mist static at its resting opacity. The aura is static at its first frame (`0 0 0 1px rgba(232,89,12,.16), 0 0 64px 8px var(--aura-haunt)`).
  - The possessed figure keeps a static afterimage `3px -2px 6px var(--ghost-haunt)`. The wisp is hidden.
  - The exorcism is instant: mist straight to 0, no ring.
  - `document.getAnimations()` is empty.
- **AA:** the mist only lightens the canvas; the shade is in text-free gutters; auras and wisps are glows of the same kind as 3's halos and never sit under a pill or chip (those have their own fill). Nothing in the haunt layer carries meaning.

### 3.2 The séance (F17)

The AI jury still found the haunting weak on a light fintech page. So while a screen is haunted, the room goes dark around the document: a lit page on a dark desk. It needs no extra markup. CSS swaps in the séance tokens (2.1) while the page mist is drawn and not exorcised: `:root:has(.haunt:not([data-exorcised]))`.

- **When:** while the page mist is drawn, so on a haunted or unverified notice, on an Inbox with any haunted notice, on the empty Inbox (its hero is the haunted specimen) and on the Exorcise screen while the reply is a draft. An at-peace notice, an Inbox where everything is at peace, and an approved reply are **lit**: the light theme of 2.1, unchanged.
- **The canvas:** `seance-canvas`, with two fixed violet glows from `seance-glow`. One is an ellipse 80% × 55% at the top centre and the other is 50% × 40% at the bottom right, each fading out by 70%. Text on the canvas takes `seance-ink`, `seance-text-secondary` and `seance-text-muted`. Links take `seance-accent`, and hover goes lighter (`seance-accent-hover`). Provenance chips and wells on the canvas take `seance-surface-muted`.
- **Ink surfaces (F18):** the AI jury found that white cards on the dark room broke the spell mid-flow, so the surfaces go dark too. Every `surface` (cards, the paper, the summary, the side panel and line view, the drawer, popovers and tooltips, inputs, the secondary pill, the approval card and the reply draft) takes `seance-surface`, and its text takes the séance text tokens, like the canvas. Each keeps its radius; `float`, `raised` and `overlay` become `seance-shadow-float`, `-raised` and `-overlay` (2.1), so every card sits on the dark with a violet glow edge. When the paper burns (3.1), its aura takes the place of the edge.
- **Inside an ink surface:** wells, provenance chips and row hover take `seance-surface-muted`; hairlines `seance-line`; citation and USITC chips `seance-accent-50` with `seance-accent` text; the fog over the paper `seance-fog`; the dropzone edge `seance-dropzone-edge`. Rows, pills and callouts take the séance status hues (2.1): a dark tint with a light word. The 3px edges and the glows keep their 2.1 values, so a possessed line still burns ember on the dark. Figures keep their size, tabular digits and provenance chip; only their colours change.
- **Ink fills stay ink:** the primary pill, the toast and a ticked approval box keep `ink` (`#14161c`) with white text, in the séance and while the room lights up, so the one pill never fades.
- **Focus ring:** every ring in the séance is `seance-accent`, on the canvas and inside a surface, since both are dark. It is ≥3:1 on the canvas, the fogged canvas, a surface and the fogged surface.
- **The one primary pill** stays near-black (`ink`). On the dark it gets a 1px `seance-edge` ring and a `0 0 28px -4px seance-halo` glow, so it reads as the one thing to press. It is never filled violet.
- **Denser fog:** the page mist takes `seance-mist`. Its vertical masks are denser: A runs 100% → 85% at 50% → 60% at the top, and B runs 100% → 80% at 45% → 30% at the top. The opacity function (3.1) and the drift are unchanged. The first-load veil takes `seance-veil`, so the page emerges from the dark and not from a white flash.
- **The paper burns:** `aura-haunt` becomes `seance-aura-haunt` and `glow-haunt` becomes `seance-glow-haunt` (also used by the haunted pill, the kind icon and the wisp). The keyframes are those of 3 and 3.1.
- **Inbox hero:** on the empty Inbox the Notices list drops its card, so the hero sits straight on the séance canvas: the ghost glyph in `seance-ink` with a `drop-shadow(0 0 14px seance-halo)`, the headline, the line, the `Try a specimen` pill and the tilted specimen paper with its ember aura. The `Add a notice` card is an ink surface beside it, and the specimen paper is an ink surface too.
- **The exorcism lights the room:** when the ritual's ghost leaves the notice (3.3, `leaving`; at once with reduced motion) the fog lifts and the room comes back to calm. It is the ending of the ritual, never a flip on navigation: every haunted screen, the Exorcise screen and phone included, stays in the séance until then. Every swapped token (canvas, canvas glow, surfaces, text, accent, status hues, mist colour) fades back to its light value over `calm` 900ms ease-out, so the dark cards turn into lit paper instead of flashing white, while the mist lifts over 1.2s and the calm ring goes out (3.1). The tokens are registered colours (`@property`), so one transition on the root carries every element. Unticking brings the séance back over the same 900ms.
- **Full height:** the canvas glows (`background-attachment:fixed`) and the page mist (`position:fixed`) belong to the viewport, so on a scrolled tall page they are there at every scroll position. A full-page capture draws fixed layers in its first viewport only, so screenshots of tall séance pages are taken with the viewport set to the page height.
- **Reduced motion:** the séance has no motion of its own. The glows are static and the mist rests (3.1). Approval lights the room at once, with no fade. `document.getAnimations()` stays empty.
- **AA:** every séance text token is ≥4.5:1 on the *fogged* canvas and on the *fogged surface* (2.1), the worst cases. The ring is ≥3:1 on both. Every séance status word is ≥4.5:1 on its tint, `seance-ink` on every tint is ≥4.5:1 and every edge is ≥3:1 on `seance-surface`.

### 3.3 The exorcism moment (F22)

The AI jury still read the haunting as a dark theme with fog that flips to light on approval. So the approval is now a moment on the notice itself: a short ritual on a `The notice` card on the Exorcise screen, ending in the lit room. Code: `components/NoticeRitual.tsx`, `lib/ritual.ts`, the block marked `ritual` in `globals.css`.

Tokens (defined once, the same in the séance and lit, so they need no séance stand-in):

| Token | Value | Use | Contrast |
|---|---|---|---|
| `seal-wax-hi` | `#c2303a` | wax highlight stop (top left) | seal-ink 5.0 |
| `seal-wax` | `#a51d2a` | wax body stop | seal-ink 6.8 |
| `seal-wax-rim` | `#6a0f19` | wax rim stop | seal-ink 11.2 |
| `seal-ink` | `#fff1e6` | the seal's direction word and amount, and the impressed ring at .32 | ≥5.0 on every stop |
| `ghost-paper` | `#f7f4ec` | the paper ghost's sheet | ghost-ink 14.4 |
| `ghost-fold` | `#e2dac6` | its folded corner | ghost-ink 11.4 |
| `ghost-ink` | `#241f38` | its eyes, amount and word; its edge and rules at .16 | - |
| `ritual-fog` | `rgba(124,112,196,.45)` | the fog wisps behind each line before the ritual (masked by the page mist's noise, so most of the band is thinner) | at full strength on `seance-surface`: seance-ink 8.7, text-secondary 6.2; on `seance-haunt-bg`: 7.8 / 5.5. Line text is ink or text-secondary only |

The seal's red is wax, not a status hue: it is drawn only as the seal, never on a line tint, a pill, a link or a button. The burning line keeps the `haunt` ember.

The card (`section` named "The notice", ink surface, radius `lg`, `raised`): label `THE NOTICE`, the notice title (`body` 500, one line) and the notice-level pill (`! Haunted · n`, then `✓ At peace` from `leaving`). One row per assessed line: grid `1fr 56px` (desktop `1fr 64px`), min-height 64, radius `sm`. On desktop the label and the figures share one line (figures right-aligned); on phone the figures go under the label. The left column holds the label (`caption` `text-secondary`, one line with an ellipsis and the full text in `title`), the stated `<Figure>` and, on a disagreeing line, `→` and the recomputed `<Figure>` (they wrap in the column, never under the slot); an unsupported line adds its `⊘ Not checked` pill; every line has its state in words for screen readers ("Verified", "Mismatch: the notice states $57.96 less than the engine computes"). The 56px slot on the right holds the mark and nothing else, so a mark never covers a figure.
- Placement: the card opens the main column, above the reply draft (desktop and phone), so the notice is the first thing on the screen after the title and the approval checkbox stays above the fold in the side column. When the approval is accepted and the card is less than half on screen (the user scrolled down to read the draft), it scrolls to the centre, smoothly only with motion allowed.

Haunted (the reply is a draft): each row sits in `ritual-fog` wisps (the page mist's fractal noise as a mask, a different patch per line, faded at the ends; behind the text by stacking, drifting 2.5% over 9s); a disagreeing row has the `haunt-bg` tint, the 3px `haunt-edge` bar and the 2.4s `pulse-h` glow, and its slot a 36px dashed `haunt-edge` ring with `!` in `haunt-fg` where the seal will go. Checks are hidden.

Playing (the server accepted the approval; line *i* starts at *i* × `stagger` 260ms):
- 0ms: the wisps blow off sideways (`translateX(26%) scaleX(1.35)`, blurring to 10px, fading) over 700ms.
- +140ms: the ink settles: the text blurs 1px and lifts 1px at 35%, then is sharp, over 620ms.
- A matching line, +360ms: the check (24px, `calm-bg` disc, `calm-fg` 2px stroke) scales in from .6 over 420ms and its stroke draws over 380ms.
- A disagreeing line, +280ms: the row burns (its ember ring flares wax-red, a 44px glow, then the tint and glow fade out over 900ms) and at +300ms the seal stamps: from `scale(2.4) rotate(-34deg)` and blurred, overshooting to `.92`, to rest at `rotate(-12deg)` over 560ms with `cubic-bezier(.3,1.45,.5,1)`. The seal is a 56px (desktop 64px) wax blob (a radial gradient of the three wax stops, two soft drop shadows), an impressed ring, the direction word (`over` when the notice states more than the engine, `under` when less; 7.5px 700 caps) and the line's difference (11px 700 tabular, smaller for long amounts), both `seal-ink`. Never "refund", "credit" or "recovered": an undercharge is called one.
- After the last line ends ((*n* − 1) × 260 + 900ms) the paper ghost (76px wide, 96px on desktop: a sheet with a folded corner and a sheet-ghost hem, two ink eyes, the total difference and the word `exorcised`) rises out of the card's top edge, its hem overlapping the paper by 20px: flat (`scale(.7,.12)`) to upright over 500ms (the peel), then it floats up and left 232px with a slight sway, fading out, over the rest of its 1.8s. A violet `seance-halo` drop shadow lifts it off the dark. It carries the engine's difference on the printed total, or the one sealed line's; with nothing sealed there is no ghost.
- Leaving (the peel is done): the room lights (3.2, 900ms) and the mist lifts (3.1) while the ghost floats away; the pill turns `✓ At peace`.
- Settled (the ghost's float is done, or at once): the ghost is removed; the fog is gone; checks drawn; seals at rest; the burning stops; a summary under a hairline, `role=status`: `✓ 1 line sealed into your reply.` (`calm-fg` 600) `Its total is off by $57.96 computed: the notice states less than the engine computes.`
- JS sets only `data-ritual` (timers from `lib/ritual.ts` `timeline()`, whose constants equal `--stagger`, `--line`, `--peel`, `--ghost`). An untick or an edit cancels it and the card is haunted again; each new accepted approval replays it once; an approved draft opened later is settled at once.

Reduced motion: no ritual: approval goes straight to settled (no ghost) and the room is lit at once; `document.getAnimations()` stays empty.

## 4. Components

- **Primary pill**
  - `bg-ink text-white rounded-full shadow-pill`, height 52 (desktop) / 56 (phone), padding-x 24, `body` 500, optional 18px leading icon.
  - Hover `ink-hover` with translateY(-1px) over 120ms. Pressed: scale .98.
  - **Max one per screen**, top-right of the page header (desktop) or a sticky thumb bar (phone).
  - Disabled: `disabled-bg/fg`, no shadow, `aria-disabled` plus helper text explaining why.
- **Secondary / ghost**
  - Secondary: white, radius pill, height 44, shadow `float`, `text-secondary` (ref 02's "Send Money").
  - Ghost: no fill, `text-secondary`, `surface-muted` on hover.
  - Text links are `accent` with underline on hover.
  - Min target 44×44 everywhere.
- **Status pill:** height 24, px 10, `rounded-full`, `label`-sized text but sentence case at 12/16 600, 12px icon plus a word, status bg/fg, no border.
  - Line level: Disagrees, Unverified, Verified, Confirm, Not checked.
  - Notice level: `! Haunted · 2`, `? Unverified`, `✓ At peace`.
  - Draft level: Draft, `✓ Approved`.
- **Sound toggle** (F28, `components/SoundToggle.tsx`): a ghost button at the right end of the header on the inbox, the notice page and the Exorcise page. Its visible text `Ritual sound` is its whole accessible name; the state is `aria-pressed`, a speaker icon (waves on, a cross off) and the title `Ritual sound is on` / `off`. Height 44. Off by default; the choice is kept in `localStorage` and read after hydration. No AudioContext exists until the user turns it on.
- **Confirm conflict** (F28): if a value was confirmed elsewhere with a different value, the confirm form shows one `role=alert` line inside the form naming the field and the confirmed value, refreshes, and keeps what the user typed in the fields still flagged.
- **Reading chip** (F27, `components/ReadingChip.tsx`): says where a notice's reading came from, beside the status pill in the notice header and in each inbox row. One of `Recorded reading (demo)` (a saved model reply replayed for this exact file), `Read live by a local model` (or `a cloud model` with Bedrock) and `Typed in by you`; the detail sentence is read with it by screen readers. Height 16, px 6, `rounded-xs`, 11/16 600, `surface-muted` fill, `text-secondary` text and a 1px `line` ring, so it reads lit and in the séance (above 7:1 lit, 10:1 séance). It is provenance, not a status: no status hue, no glyph, not focusable. A notice that is reading or failed has no chip.
- **Failure card** (F27, notice view): `This notice could not be read`, the plain reason, then an action row: `Type it in yourself` (the screen's one near-black pill, to `/notices/{id}/enter`) and `Try reading again` (secondary), and one line on starting Ollama with `qwen2.5vl:7b`. A failure is never a dead end.
- **Enter page** (F27, `/notices/{id}/enter`, light canvas): `Type in the notice`, one line saying no model read the file, then the form: notice kind radios in a fieldset, entry number, 1 to 10 lines (each a fieldset `Line N` with description, HTS code, value, duty rate as printed and duty amount), MPF and HMF as printed (optional). Every control is at least 44px tall with a visible label; errors sit under their field with `aria-invalid`, and focus goes to the first bad field. `Check these figures` is the one near-black pill.
- **Source chip** (F26, line panel): says where the HTS candidates and CROSS rulings came from. One sits beside the `Candidate HTS codes` label and one beside `CROSS rulings`, once a lookup ran. Height 20, px 8, `rounded-full`, 11/16 600, no icon and no number. It is not a control, so it has no hover and no target size.
  - `via tariff-mcp`: `accent-50` fill and `accent` text (5.4:1); in the séance `seance-accent-50` and `seance-accent` (6.7:1). It is a citation-style chip, so it stays within the accent's "citation chips" use: it names the source of the cited lines.
  - `in-process`: `surface-muted` fill and `text-secondary` text (7.5:1); in the séance `seance-surface-muted` (10.3:1). It shows when the web server read the index itself because the tariff-mcp server did not answer. The chip says `tariff-mcp` only when the server answered and its result passed the check, so a fallback never wears the accent.
  - Never shown when the index is not built. Screen readers hear the whole sentence once ("HTS candidates looked up via tariff-mcp"); the visible label is `aria-hidden`.
- **Inbox list row**
  - Layout: 40px kind icon in a `surface-muted` circle; title `body` 500 (e.g. "CBP Form 29 · Notice of Action"); a short line in `caption`; right-aligned `<Figure>` amount at stake; status pill; time in `caption`.
  - Height 72. Rows are separated by `line` hairlines inside **one** surface, never separate bordered boxes. Hover: `surface-muted`, radius `sm`.
- **`<Figure value prov size>`**
  - `prov` is required: `stated | computed | tariff`, plus `source`. The number is drawn in `.num`.
  - The provenance tag is a tiny chip right after the number: 11/16 600 lowercase word (`stated` / `computed` / `tariff`), `surface-muted` bg, `text-secondary`.
  - Tapping the tag opens a popover with the source: notice page and box, engine formula id, or HTS edition/revision.
  - **Unsourced:** if `prov` is missing, the value is **not rendered**. It shows `—` plus a `⊘ Unsourced` pill in unsupported style. In dev/test it throws so the test fails.
- **Side panel** (Notice view, desktop): a `surface` card, radius `lg`, `raised`, sticky at top 24, width 5/12, scrolls internally. Sections are separated by 32 space, not borders.
- **Drawer:** from the right, 560px, radius `xl` on the left corners, `overlay`, scrim `rgba(20,22,28,.24)`. Slides 320ms `ease-out`. Esc and scrim click close it, focus is trapped, and focus returns to the trigger. On phone it is a bottom sheet with radius `xl` on top, max 92vh, and a drag handle (36×4, `line`).
- **Draft block** (Exorcise)
  - A paragraph on the paper surface. Hover/focus shows a `surface-muted` fill and an edit caret.
  - Contenteditable is plain text only.
  - Citation chips `[1]` are 20px high, `accent-50` bg, `accent` text, and link to the sources list (HTS line, CROSS ruling number, notice box).
  - A figure inside the prose must be a `<Figure>` token, not typed text.
- **Approval card**
  - A full-width checkbox-card: 24px box, radius `xs`, `ink` check. Label "I approve this exact draft". Sub-line in mono: `sha256 9f3c…a1 · 3 paragraphs · 4 citations`.
  - Unchecked by default. Checking it records approval for the current hash.
  - Below it: `Export PDF` primary pill, disabled until approved, with helper text "Approve the draft to export".
  - Any edit unchecks the box, flips the pill back to `Draft`, and shows a toast.
- **Confirm form** (a flagged value, F20)
  - One field per flagged value: a label, the value as read in a mono input, and a `caption` hint naming where it was read ("Read from page 1"). The hint is the input's description, not part of its name.
  - Labels are plain words in sentence case, `body` 500 `ink`, never the `label` micro style: they say what the value is on the paper, not the schema name. "Printed total" (the name of a total line), "MPF amount" (the figure printed for it), "Duty rate", "Duty amount", "Value of the goods", "Tariff code (HTS)". A short form a notice prints (MPF, HMF, HTS) is kept beside its plain name, never alone where a word would do.
  - **A repeated total is asked once, as its number** (F21): when a total line's name and amount are both flagged, the form shows one `Printed total` field holding the printed amount; its description names the line ("Printed as “Merchandise Processing Fee” · read from page 1"). Confirming it confirms the name as read. A lone flagged total name is labelled "Total line name".
  - **Numbers are checked before anything is sent** (F21): an amount is digits, 0 or more, with up to 2 decimals (a `$` and comma grouping are allowed and dropped; it is stored as 44.50); a quantity is digits, 0 or more. A bad value gets `aria-invalid`, a 2px `haunt-edge` outline and a `caption` line under the input ("! Enter an amount like 44.50: digits, 0 or more.", the `!` in `haunt-fg`) that is part of its description; focus moves to the first bad field and nothing is posted. Typing clears it. The server runs the same check and refuses with 400 naming the field. Numeric inputs use `inputmode=decimal`.
  - The submit is a secondary pill, so the screen keeps its one near-black pill.
- **Empty state:** centred within the list surface. A 96px line-art ghost-in-document glyph (ink 1.5px stroke, no fill colour), a `heading`, one `body` line, and one action.
- **Upload dropzone**
  - `surface-muted`, radius `md`, 1.5px dashed `dropzone-edge`, min-height 160. Icon plus "Drop a PDF or photo" plus `caption` "or browse".
  - Drag-over: `accent-50` fill and a solid `accent` border.
  - Error: the dashed border turns `haunt-edge`; below it a `role=alert` callout, `haunt-bg` fill, `haunt-fg` caption text, radius `sm`, 16px alert icon (`aria-hidden`), naming the problem and the next step. The input gets `aria-invalid` and `aria-describedby`; focus stays put. Cleared on the next attempt.
  - Below it: the forward address in mono, e.g. `notices+abc@in.noticeexorcist.app`, with a Copy ghost button.
- **Toast:** bottom-centre (phone: above the thumb bar). `ink` bg, white text, radius `md`, `overlay`, max 420px. Slides up 12px and fades in over 200ms. Auto-dismiss after 5s, except errors and "approval cleared", which stay until dismissed. `role=status`.

## 5. Screens

**Sound (F28, optional, off by default).** Web Audio only: no files, no network. A soft wind (filtered noise, low gain, slow swell) plays while the screen is a séance and fades out over 0.8 s when it ends; each wax seal lands with a short low thud; the paper ghost leaves with a short rustle. With reduced motion there is no wind and the end state gets one thud. The paper ghost starts from the centre of the notice card, so it never crosses the status pill.

### 5.1 Inbox (first screen)

```
 ◐ Notice Exorcist                                                  (avatar)   ← 64px bar on canvas, no fill
 Inbox                                   ( ⇪ Upload a notice ) ( Try a specimen )   ← title, a secondary + the one pill
 $1,284.60 computed                                                                  ← display, <Figure>
 at stake across 2 haunted notices · 1 at peace                                      ← caption
┌──────────────────────────────────────────────────────────┐ ┌──────────────────────────┐
│ Notices                                       All ▾      │ │ Add a notice             │
│ (◫) CBP Form 29 · Notice of Action    $852.25 computed   │ │ ┌ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┐ │
│     Rate advance on 2 lines · Entry …4501  [!Haunted·2] 2h│ │   Drop a PDF or photo    │
│ ──────────────────────────────────────────────────────── │ │ └ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ┘ │
│ (✉) DHL duty invoice                  $432.35 computed   │ │ Or forward the email to  │
│     Duty and brokerage, 4 lines      [?Unverified]   1d  │ │ notices+abc@in…  [Copy]  │
│ ──────────────────────────────────────────────────────── │ │                          │
│ (◫) CBP Form 28 · Request for information        —      │ │                          │
│     Asks for mug material and invoice  [✓At peace]   5d  │ │                          │
└──────────────────────────────────────────────────────────┘ └──────────────────────────┘
   8 cols, one surface                                            4 cols
```

- **Empty state** (this is also the marketing hero, since there is no separate landing page):
  - One headline: "Exorcise your customs notice".
  - One supporting line: "Forward or upload a CBP Form 28, 29 or courier duty invoice. We check every figure and draft a cited reply you approve."
  - One action: the **Try a specimen** primary pill.
  - One strong visual: a live specimen notice card tilted at 2° with two glowing lines (the real component).
  - The hero sits straight on the séance canvas (3.2), with no card under it.
  - The dropzone and forward address sit below, as secondary.
- **With notices** (F19): `Try a specimen` stays the one pill, since the specimen walk is the demo path. The header holds the same pair as the hero: `Upload a notice` as a secondary pill, then `Try a specimen` top-right. There is no second specimen link in the Add a notice card.
- **Try a specimen** opens the copy of that specimen nobody has confirmed yet. Since F23, when every copy was confirmed, the press restarts the newest copy at its confirm step (its confirmed values, reply draft, approval and export are cleared: specimens are sample data) instead of filing another, so presses never pile up copies and every walk starts at the confirm step. Uploaded and forwarded notices are never touched.
- **With notices** (F23): under the title one `body` `text-secondary` line says what the product does ("Forward or upload a customs notice. Every duty and fee is recomputed in code, and every reply is a cited draft you approve."). The display figure carries a `label` above it, `RECOMPUTED DUTY AND FEES`, and the caption counts the notices: `recomputed across 3 notices: 2 haunted · 1 at peace · 1 couldn’t read`. A notice that could not be read is counted on its own, never as haunted.
- **Phone:** title, display number and caption first. Rows are full-width inside one surface: icon, title, short line plus time; the amount and pill stack on the right. The sticky bottom pill is `Try a specimen`, empty or not. The "Add a notice" card moves below the list, and its dropzone (with Take a photo) is the upload.

**Landing, the first 10 seconds (item 4).** The empty inbox opens on the stake: `Specimen CBP Form 29 · reply due …`, then `The notice bills $17,519.09` (stated) and `Recomputed: $17,151.72` (computed) at 30/44px, then one paragraph naming the gap and line 1. Every figure comes from the specimen's reading and duty-engine (`lib/inbox specimenStake`), drawn by `Figure` with `plain` (text tags, no Tab stop) and `tick`. Under it, the one call-to-action card (an ink surface with a Magic UI border beam), holding `Try a specimen`, which opens that notice in one click. Below the fold: the pipeline (Magic UI animated beams) and three Magic UI magic cards, each with blur-fade. Motion: the tickers count once in about 1.1 s from the final width; the server renders final values; with reduced motion nothing moves and there is no beam.

### 5.2 Notice view

```
 ← Inbox
 CBP Form 29 · Notice of Action   [! Haunted · 2]                ( Exorcise this notice )
 Entry 123-4567890-1 · received 12 Nov · respond by 10 Dec            (mono / caption)
┌ NOTICE SAYS ────────────┬ RECOMPUTED ─────────────┬ DIFFERENCE ────────────┐  one surface,
│ $4,812.40 stated        │ $3,960.15 computed      │ $852.25 computed       │  label + number-lg
└─────────────────────────┴─────────────────────────┴────────────────────────┘
┌ paper (7 cols) ░fog░ ───────────────────────┐ ┌ Line 3  [! Disagrees] (5 cols, sticky) ┐
│ 1 Ceramic mugs, 240 pcs   $1,204.00 [✓]     │ │ What this means                        │
│ 2 Steel trivets  ▒amber glow▒ [? Unverified]│ │ "CBP moved this line to a 6.5% code.   │
│ 3 Mug lids  ▓ember glow▓ $612.00→$64.80 [!] │ │  At 6.5% the duty is far lower…"       │
│ 4 MPF                     $31.67  [✓]       │ │ Notice $612.00 stated · Ours $64.80 c. │
│ 5 AD/CVD deposit  ┆ [⊘ Not checked]         │ │ See the math →          (accent link)  │
│                                             │ │ CANDIDATE HTS CODES                    │
│                     View original scan ↗    │ │ 6912.00.48  Free  · tariff  [cite]     │
└─────────────────────────────────────────────┘ │ 3924.10.40  3.4%  · tariff  [cite]     │
                                                │ CROSS RULINGS                          │
                                                │ N312345 · 2020 · "ceramic lids…" ↗    │
                                                └────────────────────────────────────────┘
```

- The selected line gets an `accent-200` 2px outline (selection = accent).
- HTS codes carry the caption "Candidates, not a final classification".
- **Phone:** one job per screen.
  1. Title, status pill and the three summary figures as a compact list: one row per figure, label left, figure right, `See the math` on the line below. It keeps line 1 above the sticky pill on first load at 390×844.
  2. The haunted line list (full width, glows intact). The page ends with bottom padding taller than the thumb bar, so the last line scrolls clear of it.
  3. Tap a line to open a full-screen line view (back arrow, explanation, figures, HTS, rulings). "See the math" opens a bottom sheet.
  - The sticky thumb pill is `Exorcise this notice`.

### 5.3 Calculation drawer

```
                                         ┌──────────────────────────────── ✕ ┐
                                         │ How line 3 was computed            │
                                         │ [! Mismatch]                       │
                                         │ ┌ surface-muted, mono ───────────┐ │
                                         │ │ duty = entered value × rate     │ │
                                         │ │      = $996.92 stated × 6.5%    │ │
                                         │ │      = $64.80 computed          │ │
                                         │ │ rounding: half-up to cents, once│ │
                                         │ └─────────────────────────────────┘ │
                                         │ RATE TEXT  "6.5%"  HTS 6912.00.48  │
                                         │ Source: USITC HTS 2026 Basic Ed. ↗ │
                                         │ NOTICE SAYS        RECOMPUTED       │
                                         │ $612.00 stated     $64.80 computed  │
                                         │ Difference $547.20 computed         │
                                         │ caption: Computed by duty-engine,   │
                                         │ not by the AI model.                │
                                         └────────────────────────────────────┘
```

- `Match` uses the calm pill and `Mismatch` the haunt pill. This is a reading surface, so it has **no** primary pill.
- On phone it is the same content in a bottom sheet.

### 5.4 Exorcise (draft, approve, export)

```
 Exorcise the notice   [Draft]                                     (Export PDF ⃠ disabled)
 Reply to CBP Form 29 · Entry 123-4567890-1
┌ paper (8 cols) ─────────────────────────────────────┐ ┌ Approve (4 cols, sticky) ────┐
│ Dear Officer …                                       │ │ You are approving            │
│ ┊ At the 6.5% rate for 6912.00.48 [1], duty on     │ │ sha256 9f3c…a1 · 4 citations │
│ ┊ line 3 is $64.80 computed, not $612.00 [2] …      │ │ ┌──────────────────────────┐ │
│ ┊ (hover = editable block)                          │ │ │ ☐ I approve this exact   │ │
│ SOURCES  [1] HTS 2026 6912.00.48 ↗ [2] N312345 ↗    │ │ │   draft                  │ │
│ Not legal advice. Draft only, never filed.          │ │ └──────────────────────────┘ │
└──────────────────────────────────────────────────────┘ │ Approve the draft to export  │
                                                         └──────────────────────────────┘
```

- `The notice` ritual card (3.3) opens the main column, above the reply draft.
- The single primary pill (`Export PDF`) sits in the header. It is disabled until approved.
- After approval: the pill becomes `✓ Approved` and the export pill is enabled.
- **After export** (F20, F23): the helper line under `Export PDF` becomes a status, `✓ Approved and exported 19:42 · notice-reply-9f3c1a2b.pdf`: the `✓`, the words and the time (the reader's local time; another day adds the date) in `calm-fg` (the approval is calm, 3), the file name in mono `text-muted`, `role=status`. The server remembers the export for that exact approved text, so the status survives a reload; an untick or an edit forgets it.
- **No races** (F23): a tick that lands while an edit is still saving waits for the save and approves the saved text; a second click on the box while a tick is on its way does nothing; a double click on `Export PDF` makes one PDF. A newer approval or export dismisses an older error toast. The pill itself stays the one near-black pill and can export again. An edit that clears the approval clears the status too, since the file no longer matches the text. A failed export says so in the toast and sets no status.
- **Phone:** the draft blocks are full width. The sticky bottom stack holds the checkbox row (56px) above the `Export PDF` pill (56px), both in thumb reach.

### 5.5 PDF export (print)

- **Page:** Letter by default, A4 as an option, 0.75in margins.
- **Type:** Geist 10.5/15, headings 14 and 18, Geist Mono 9.5 for codes and formulas, tabular numbers.
- **Colour:** black and greys only, with no glows or tints. Status appears as words in brackets (`[Mismatch]`).

```
┌──────────────────────────────────────────────┐
│ Response to CBP Form 29 · Entry 123-4567890-1│  18pt
│ Prepared by <importer> · 14 Nov 2026         │
│ ──────────────────────────────────────────── │
│ <approved draft text with [1] footnotes>     │
│ ──────────────────────────────────────────── │
│ Calculation trail                            │  table: line · formula · inputs (source)
│ 3  value × rate  $996.92(stated) × 6.5%      │  · rate text + HTS edition · notice vs
│    (tariff, HTS 2026 Basic) = $64.80 [Mism.] │  recomputed · rounding rule
│ Sources  [1] … [2] CROSS N312345 …           │
│ ──────────────────────────────────────────── │
│ Not legal advice. Draft only, never filed by │  footer on EVERY page + page x/y
│ Notice Exorcist. Approved hash 9f3c…a1       │  + approval hash
└──────────────────────────────────────────────┘
```

## 6. Not done if…

Use this checklist against screenshots.

**Canvas and surfaces**
- [ ] A lit screen's page background is not `#eef0f4`, or a haunted screen's is not `seance-canvas` (3.2).
- [ ] A surface stays white in the séance, or a séance surface has no violet glow edge (F18).
- [ ] A screen is dark in the séance but flashes white when the reply is approved, instead of lighting over 900ms (instant with reduced motion).
- [ ] The séance glow or mist stops partway down a tall page while scrolling.
- [ ] A white card sits on a white page, or cards are drawn with borders instead of shadow `float`.
- [ ] A surface radius is outside 16–20px.

**Reading (F27)**
- [ ] A read notice has no reading chip, or a reading or failed notice has one.
- [ ] A recorded replay is not labelled `Recorded reading (demo)`.
- [ ] A failure card offers no next step (`Type it in yourself` and `Try reading again`).

**Sound and phone (F28)**
- [ ] Any sound plays before the user turns `Ritual sound` on, or keeps playing after it is turned off.
- [ ] The skip link's text is unreadable in the séance (its text must use the swapped `surface` token).
- [ ] At 390 a sticky bar covers the last line or button of a page, or the inbox with notices has no Upload near the top.

**Actions and colour**
- [ ] A screen has more than one near-black pill. A primary action is green, orange or violet.
- [ ] The violet accent appears on a glow, a status pill or a button fill.
- [ ] A status hue appears on a link or a chart series.

**Layout and hierarchy**
- [ ] The first thing on a screen is not a title, a status or the one primary action.
- [ ] Sections are under 48px apart on desktop (32px on phone).
- [ ] A list row has no kind/title, short line or time, or reads as equal-weight text.

**Status**
- [ ] Any status is shown by colour alone, with no word or icon.
- [ ] A source chip says `tariff-mcp` after a fallback, or shows when the index is not built (F26).

**Figures**
- [ ] Any figure lacks a `stated` / `computed` / `tariff` tag.
- [ ] A figure without provenance renders a number.
- [ ] Money is not tabular, or does not show 2 decimals.

**Haunted document**
- [ ] Disagreeing and unverified lines look the same.
- [ ] A verified line still glows.
- [ ] The fog covers text contrast.
- [ ] With reduced motion on, anything pulses or slides, or the glow disappears instead of going static.
- [ ] A haunted notice or Inbox does not read as haunted at a glance: no visible mist, no aura, no possessed line (3.1).
- [ ] The haunt layer appears on an at-peace notice, or after the reply is approved.
- [ ] A haunted notice or Inbox hero is drawn on a light canvas, or an at-peace notice or approved reply is still dark (3.2).
- [ ] Approval flips the room to light at the tick instead of at the end of the ritual, or any screen flips theme on navigation (3.3).
- [ ] The seals on the ritual card do not number the disagreeing lines, a seal or the ghost covers a figure once settled, or the ghost widens the page (3.3).
- [ ] Any copy calls an undercharge money back: "refund", "credit" or "recovered" (3.3).

**Approval and export**
- [ ] `Export PDF` is clickable before approval, or after an edit to an approved draft.
- [ ] The PDF lacks the "Not legal advice. Draft only, never filed" footer on every page, the calculation trail, or citations.
- [ ] After `Export PDF` nothing on the screen says the PDF was made (F20).
- [ ] A confirm-form label is a schema name, an uppercase micro label or a bare abbreviation (F20).
- [ ] A cited CROSS ruling is about other goods than the line it is cited for (F20).

**Phone**
- [ ] The phone layout is a shrunk desktop table.
- [ ] The primary action is not in the bottom thumb zone.
- [ ] At 390×844 the sticky pill covers line 1 of a notice on first load, or the last line or approval card at the end of the page.
- [ ] Body text is under 16px, or a target is under 44px.

**Overall look**
- [ ] It looks like Bootstrap or a default admin kit: grey header bars, bordered form boxes, a blue default button.
- [ ] There are Halloween props: bats, drips, a pure-black or orange page, or a novelty font.


**Refs that influenced each choice** (no shot is copied):
- 02 Sujon: canvas plus floating white cards, near-black pill with white secondaries, big title plus muted subtitle, display-size balance.
- 01 Shakuro: number above muted caption, soft 16–18px cards.
- 03 Conceptzilla: uppercase micro labels over figures, hairlines inside one surface.
- 04 Lexora: dark top-right primary, title plus meta-line rows, small tinted "Ready" pills, a plain-sentence "needs a decision" callout (→ confirm/unverified).
- 05 Aurélien: document left with checks right, icon plus bold title plus 2-line muted explanation, blue pending / amber fail tints.
- 06 Inspakt: centred paper plus info panel, soft "Draft" chip.
- 07 Solara: editor beside a live printable preview (→ Exorcise and PDF).
- 08 NexaPay: violet single accent, large stat tiles, compact status pills.
