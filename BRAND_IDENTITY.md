# AESTYLIA — Brand Identity & Packaging Guidelines

**Brand Name:** AESTYLIA  
**Tagline:** `STYLE BEYOND THE ORDINARY.`  
**Monogram:** `AE`

---

## 1. Logo System (`assets/logos/`)

| Asset | Purpose | File |
| :--- | :--- | :--- |
| Primary Wordmark (Dark) | Light surfaces (`#F6F5F2`, `#EAE5DC`, `#FFFFFF`) | `assets/logos/aestylia-logo-dark.svg` |
| Primary Wordmark (Light) | Dark surfaces (`#0D0D0D`, `#1C1C1E`, photography) | `assets/logos/aestylia-logo-light.svg` |
| Secondary Stacked Lockup | Wordmark + hairline rule + `STYLE BEYOND THE ORDINARY.` | `assets/logos/aestylia-logo-secondary-dark.svg` / `...-light.svg` |
| `AE` Monogram Emblem | Avatar, square mark, favicon, embroidery stamp | `assets/logos/aestylia-monogram.svg`, `assets/favicon.svg` |
| Woven Neck Label Spec | Inside-collar damask woven tag (`40mm × 22mm` proportion) | `assets/logos/aestylia-clothing-label.svg` |
| Hangtag & Mailer Spec | `50mm × 90mm` swing tag & rigid carton box print | `assets/logos/aestylia-hangtag-mailer.svg` |

---

## 2. Polarity, Clear-Space & Usage Rules

- **Polarity**: Always use `aestylia-logo-dark.svg` on light surfaces and `aestylia-logo-light.svg` on dark surfaces or dim photography.
- **Clear-Space**: Maintain at least `1×` cap-height (`X`) clearance around all four sides of the wordmark and monogram.
- **Minimum Sizes**: Primary wordmark minimum `96px` digital width / `24mm` print width; `AE` monogram minimum `20px` digital / `8mm` print.
- **Do**: Keep crisp monochrome contrast, generous negative space, and exact trailing punctuation on `STYLE BEYOND THE ORDINARY.`.
- **Don't**: Do not stretch non-proportionally, apply neon gradients, drop shadows, unapproved typefaces, or invert colors onto low-contrast midtones.

---

## 3. Color Palette & Typography

### Core Palette
- **Atelier Cream / Alabaster** (`--color-bg-primary`): `#F6F5F2`
- **Warm Stone** (`--color-bg-secondary`): `#EAE5DC`
- **Pure Canvas** (`--color-surface-card`): `#FFFFFF`
- **Obsidian Ink** (`--color-ink-primary`): `#0D0D0D`
- **Washed Charcoal** (`--color-ink-secondary`): `#1C1C1E`
- **Graphite Stone** (`--color-ink-muted`): `#6E6A63`
- **Hairline Sand** (`--color-border-hairline`): `#D6D1C7`

### Typography Stack
- **Editorial Display**: `Syne` (tight uppercase display statements)
- **Editorial Serif Accent**: `Cormorant Garamond` (italic pull quotes & serif emphasis)
- **UI / Technical Sans**: `Plus Jakarta Sans` (navigation, specs, forms, tabular prices)

---

## 4. Free Print-Ready PNG Export (2000px+ / 300 DPI)

All logos and packaging specs live as resolution-independent vector SVGs (`assets/logos/*.svg`). To export ultra-crisp print PNGs at ₹0 cost:
1. Install free **Inkscape** (`inkscape`) or **resvg**.
2. Export at `2400px` width (~300 DPI for screen printing, DTF transfers, woven labels, and carton stamps):
   ```bash
   inkscape assets/logos/aestylia-logo-dark.svg --export-type=png --export-width=2400 --export-filename=aestylia-wordmark-dark-2400px.png
   inkscape assets/logos/aestylia-hangtag-mailer.svg --export-type=png --export-width=2400 --export-filename=aestylia-packaging-2400px.png
   ```
