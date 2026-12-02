# Design reference

> **Superseded on 2026-11-26 by the owner.** The live design follows `~/Developer/kaibo` (light tokens, controls, lowercase) with Poppins, and Sora-style cover shelves. See DECISIONS.md. Current screens: `docs/screens/sora/`. The Figma measurements below are kept as a record.

Measured on 2026-11-26 with Aside (computed styles) on figma.com `/`, `/pricing/`, `/templates/` at 1440, 768, 375. Screenshots: `docs/screens/M0/figma/`. No Figma assets, fonts or copy are used.

| Property | Measured (source) | Used here |
| --- | --- | --- |
| Font families | `figmaSans`, `figmaMono` (all) | Inter and JetBrains Mono (open, similar neutral grotesque) |
| Body size / line height | 16/23.2 desktop, 22/29.7 on mobile home | 16/24, 14/20 |
| Display sizes | 72/72 hero, 56/61.6, 32/41.6 section titles (templates) | 64 hero (48 mobile), 48, 32 |
| Weights | 320, 330, 400, 450 dominate; 480/540 rare | 400 headings, 500 controls, 600 rare (rule 8 limits) |
| Letter spacing | -1.44px at 72, -0.84px at 56, -0.32px at 32 | -0.02em at 48+, -0.01em at 32 and 24 |
| Text colors | black, white, black 54%, black 65%, rgb(105,116,133) | near-black, gray for secondary (AA checked) |
| Surfaces | white, black, black 4% and 8% | white, gray-1 (muted), gray-2 (border) |
| Button | h46, radius 8, padding 12x22, black | h44, radius 8, padding x20, accent primary (rule 7) |
| Radii | 8 dominant, 24 (home cards), 9999 pills | control 8, card 12 (24 is outside the 3-token intent; kept 12), full |
| Section padding | 80 desktop, 64 at 768 (home), 40 mobile; 120 templates hero | 96 / 64 / 48 (nearest allowed grid steps) |
| Card imagery | 1:1 thumbnails (templates grid) | book covers 2:3 (rule 13), category thumbnails 1:1 |
| Motion | 180ms ease-out dominant | 150ms ease-out (rule 11), 200ms overlays |
| Shadows | none on cards | same |

Page rhythm borrowed: one large headline, one primary button, logo strip, two-up cards, fixed-ratio grids, one large stat, quotes, multi-column footer.
