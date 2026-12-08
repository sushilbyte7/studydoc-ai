# Design notes

StudyDoc AI's visual system is inspired by the **"claude" design**
(claude.com) from the open design catalogue at
https://opendesignmd.com (fetched via `/api/designs.json`, chosen from
1186 designs). Only the design tokens and editorial principles were
used as inspiration — no Anthropic branding, logo or name appears in
the product. StudyDoc AI is its own brand.

## Why this design

Most AI study tools look like cold blue SaaS dashboards. The claude
system — warm cream canvas, serif display headlines, one coral accent,
dark product surfaces — feels like a printed textbook margin: calm,
literary, and right for long study sessions. It also stands out in a
portfolio full of slate-and-indigo clones.

## Tokens used

| Role | Value |
| --- | --- |
| Canvas | `#faf9f5` warm cream |
| Surface / card | `#f5f0e8` / `#efe9de` |
| Ink / body / muted | `#141413` / `#3d3d3a` / `#6c6a64` |
| Hairline | `#e6dfd8` |
| Primary (coral) | `#cc785c`, active `#a9583e` |
| Dark surface | `#181715`, elevated `#252320` |
| Accents | teal `#5db8a6`, amber `#e8a55a` |
| Radius | 8px controls, 12px cards, 16px hero/flashcards, pills for badges |

## Typography

- Display/headings: **Newsreader** (Google serif) as the open
  substitute for the licensed Copernicus/Tiempos slab-serif, weight
  400–500, negative letter-spacing.
- Body/UI: **Inter** as the humanist-sans substitute for StyreneB.
- Code/labels/source passages: **JetBrains Mono**.

## Principles applied

- Cream canvas everywhere; pure white only inside inputs/cards.
- Coral is scarce: primary CTAs, the user's chat bubble, citation
  chips — not decoration.
- Dark surfaces for product chrome: source-passage panel, flashcard
  answer side, sample-chapter card, toasts, and the full dark mode.
- Colour-block elevation (cream → card → dark) instead of shadows;
  one soft shadow token for hover/sticky elements.
- Generous spacing, editorial serif headings ("Padho, poochho,
  samjho."), uppercase mono eyebrow labels.
- Subtle motion only: fade-up on view change, flashcard 3D flip,
  typing dots; `prefers-reduced-motion` respected for the flip.
