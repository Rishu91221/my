# Nova Horizon brand guidelines

Blueprint section 1 (brand identity and design system). This document describes the system as it is in the code. The source of truth for values is `apps/web/src/app/globals.css` (colour tokens, motion tokens) and `apps/web/tailwind.config.js` (the mapping to Tailwind classes). If a value here and the code disagree, the code wins and this file should be corrected.

## 1. Logo and mark

- **Mark.** A rounded square with a brand gradient, a stroked "N" in white, and a small white dot at the top right for the horizon. Components: `apps/web/src/components/brand/BrandMark.tsx`. Sizes: `sm` (24 px), `md` (32 px, default), `lg` (40 px).
- **Favicon.** `apps/web/src/app/icon.svg` (Next.js serves it as the favicon).
- **Logo file.** `apps/web/public/logo.svg` (512 × 512). Used by the organisation schema in the root layout.
- **Wordmark.** "Nova Horizon" in Inter, bold, tight tracking, next to the mark.
- **Clear space.** Keep at least half the mark's width free on every side.
- **Minimum size.** 24 px for the mark on screen.
- **Colour.** Use the gradient tile on light or dark backgrounds. Use the white glyph only on the gradient. Do not recolour the glyph or stretch the mark.
- **Raster.** `public/logo.png` (512 × 512) is exported from `logo.svg` for Google's organisation schema, which accepts raster images only. Re-export it whenever the SVG changes.

## 2. Colour

Colours are RGB triplets so Tailwind opacity modifiers work (for example `bg-brand/20`). Tailwind names are in brackets.

| Token | Light (hex) | Dark (hex) | Use |
|---|---|---|---|
| `--bg-base` [base] | #f5f6fa | #080b14 | Page background |
| `--bg-surface` [surface] | #eef0f6 | #0e1220 | Sections, inputs, quiet panels |
| `--bg-elevated` [elevated] | #ffffff | #141a2d | Cards, dropdowns |
| `--bg-sunken` [sunken] | #ebedf3 | #05070e | Wells, code blocks |
| `--text-primary` [primary] | #111827 | #f1f5f9 | Headings, body |
| `--text-secondary` [secondary] | #4b5563 | #b8c2d2 | Supporting text |
| `--text-muted` [muted] | #5f6675 | #7e89a0 | Captions, meta |
| `--text-link` [link] | #4f46e5 | #818cf8 | Inline links |
| `--brand-primary` [brand] | #4f46e5 | #7c3aed | Primary actions, highlights |
| `--brand-accent` [brand.accent] | #06b6d4 | #22d3ee | Secondary highlight |
| `--brand-success` [brand.success] | #10b981 | #34d399 | Success states |
| `--brand-warning` [brand.warning] | #f59e0b | #fbbf24 | Warnings |
| `--brand-danger` [brand.danger] | #ef4444 | #f87171 | Errors, destructive actions |
| `--brand-info` [brand.info] | #3b82f6 | #60a5fa | Information notices |
| `--border-focus` [focus] | #6366f1 | #818cf8 | Focus rings |

**Gradients.** `brand-gradient` runs from indigo through violet to cyan (light) and from violet through indigo to cyan (dark). Use it for primary buttons, the logo tile and the footer rule. Do not use it for body text.

**Contrast.** Checked by `apps/web/scripts/unit-contrast.ts` (WCAG 2.2 AA, 4.5:1). It reads the tokens from `globals.css` and runs in CI, and all 26 checks pass. The light brand colour moved from #6366f1 to #4f46e5, and the dark brand colour from #8b5cf6 to #7c3aed, so white button labels pass. The check covers token pairs only. It does not cover gradient stops or rendered pages.

## 3. Theme

- **Default.** With no stored choice, the site follows the operating-system setting (`prefers-color-scheme`).
- **Explicit choice.** The header toggle saves `light` or `dark` in `localStorage` under the key `theme`. Once saved, the site stops following the operating system.
- **No flash.** `ThemeScript` (`src/components/layout/ThemeScript.tsx`) sets `data-theme` before first paint when a choice is stored.
- **Toggle.** `ThemeToggle` shows the icon for the theme the visitor will switch to, and its label says so.
- **Storage blocked.** The toggle still works for the current page view.

## 4. Typography

| Role | Family | Where |
|---|---|---|
| Display | Instrument Serif (italic available) | `font-display`, page titles and hero headings |
| Body and UI | Inter | Default `font-sans` |
| Code and figures | JetBrains Mono | `font-mono`, reference codes, technical values |

Fluid heading sizes are defined in `tailwind.config.js`: `text-h1`, `text-h2` and `text-h3`. Body text should be 16 px or larger on mobile.

## 5. Shape and spacing

- **Radii.** `rounded-xl` 14 px, `rounded-2xl` 20 px, `rounded-3xl` 28 px, `rounded-4xl` 36 px. Cards use `rounded-3xl`. Buttons use `rounded-xl` or `rounded-full`.
- **Shadows.** Four levels (`shadow-sm`, `shadow-md`, `shadow-lg`, `shadow-xl`) plus `shadow-glow` for primary hover states.
- **Layout.** The `container-page` class sets the page gutter. Keep a 16 px gutter on phones.

## 6. Components

Shared primitives live in `apps/web/src/components/ui`:

- `Button` (variants: primary, secondary, ghost, outline, danger; sizes: sm, md, lg)
- `Card` (set `interactive` for clickable tiles)
- `Input`, `Textarea`, `Badge`, `Skeleton`
- `EmptyState` (a list or result set has nothing to show: say why and what to do next)
- `ErrorState` (a page or request failed: never show the raw error message, show a reference code if one exists, and offer retry and contact)

Effects live in `apps/web/src/components/effects`: `Reveal`, `CountUp`, `Spotlight`, and `StaggerItem` (staggered entrance for list items).

Route-level states:

- `src/app/loading.tsx`: skeleton layout while a public page streams in.
- `src/app/error.tsx`: error boundary with retry.
- `src/app/not-found.tsx`: 404 page.

## 7. Iconography

- Use `lucide-react` for all UI icons. Stroke icons only, sized 16 px (`h-4 w-4`) in buttons and inline text, 20 to 24 px in cards.
- Decorative icons get `aria-hidden="true"`. An icon-only control gets an `aria-label` on the control, not on the icon.
- The brand mark is the only filled icon in the system.
- Open item: a custom iconography set for service and industry pages (the blueprint asks for one). Today those pages use lucide icons assigned in `content/services.ts` and `content/site-data.ts`.

## 8. Motion

Tokens (mirrored in `apps/web/src/lib/motion.ts`):

| Token | Value | Use |
|---|---|---|
| `fast` | 140 ms | Hover, press, colour change |
| `base` | 240 ms | Dropdowns, toggles, menu open |
| `slow` | 420 ms | Entrances and list reveals |
| Standard ease | cubic-bezier(0.22, 1, 0.36, 1) | Most movement |
| Spring ease | cubic-bezier(0.34, 1.56, 0.64, 1) | Small confirmations only |
| Stagger step | 60 ms, capped at 600 ms | Lists of items entering together |

Rules:

1. Motion explains a change. It never decorates the page for its own sake.
2. Move small distances: 12 px for entrances, 2 px for press feedback.
3. Animate `opacity` and `transform` only. Do not animate layout properties.
4. Never make the visitor wait for motion before they can act. Content is visible in the server HTML.
5. **Reduced motion.** When `prefers-reduced-motion: reduce` is set, the global CSS in `globals.css` shortens animations to 0.01 ms, and JavaScript motion checks `useReducedMotion()` (`src/lib/use-reduced-motion.ts`) and skips the movement. Opacity changes may remain.
6. The `.aurora` background animation stops under reduced motion (`globals.css`). The mesh gradient is static and does not animate.

## 9. Writing and tone

- Plain English. Short sentences. Name the thing the visitor will get.
- Hindi-speaking visitors are served in English today. Multilingual switching is an open item (blueprint section 2).
- Error and empty messages say what happened and what to do next. They do not blame the visitor.

## 10. Accessibility

- Target: WCAG 2.2 AA (blueprint section 30). Not yet verified.
- Focus rings use `focus-visible` with the `focus` token. Do not remove them.
- Every interactive element has a name a screen reader can announce.
- Status messages use `role="status"` (polite) and errors use `role="alert"`.
- Touch targets: the design target is 44 px. Header controls are 40 px today, which is an open item.

## Change log

- Session 20 (slice 1): added the motion library and hook, `BrandMark`, `icon.svg`, `public/logo.svg`, pre-paint theme script, OS-following theme toggle, `EmptyState`, `ErrorState`, route `loading.tsx` and `error.tsx`, and this document.

## 9. Iconography

The Nova Horizon icon set lives in `apps/web/src/components/brand/icons.tsx`: Horizon, Signal, Shield, Layers, Pulse and Orbit. They are drawn on a 24-unit grid with a 1.75 stroke and inherit colour from the text. They are decorative unless given a title. The live reference is the `/brand` page.

## 10. Component library

Components are in `apps/web/src/components/ui` and `apps/web/src/components/effects`. The live reference, with every variant, is the `/brand` page. A new component is added there before it is used on a public page.

## 11. States

Every data-driven view has four states: loading (a skeleton that keeps the layout still), empty (what is missing and what to do next), error (what went wrong, in plain words, and a way forward) and success (the result in place, with the next step).
