# Site theme and site text in the CMS

Blueprint sections 1 (brand and design system), 2 (public website, multilingual), 13 (CMS) and 30 (contrast, WCAG AA).

## What is wired

- **Theme.** The admin site editor sets colours for light and dark mode (brand, accent, page and section background,
  text, secondary text, links), a body font, a heading font, corner radius and container width. The API checks every
  value and refuses the save with the reasons when text would not reach 4.5:1 contrast on its surface.
  The public layout writes the saved theme as a stylesheet on every page.
- **Site text.** The admin site editor has a Site text section with one field per built-in line. An empty field shows
  the built-in text. The footer is the first consumer; more pages move over as they are migrated.
- **Old sites.** Sites saved with the single primary colour are read and saved in the new shape. The brand colour
  carries over to both modes, as before.

## Where things live

| Concern | API (authority) | Web |
|---|---|---|
| Theme rules, contrast, legacy migration | apps/api/src/cms/theme.rules.ts | apps/web/src/lib/theme.ts (palette generated from the API file) |
| Copy validation | apps/api/src/cms/copy.rules.ts | apps/web/src/lib/copy.ts (resolver) |
| Built-in text | | apps/web/src/content/copy.catalogue.ts |
| Site document validation | apps/api/src/cms/document.rules.ts | apps/web/src/lib/cms-document.ts, cms-public.ts |
| Editor | | apps/web/src/app/admin/dashboard/cms-pages/page.tsx |
| Public output | | apps/web/src/app/layout.tsx, Footer.tsx, tailwind.config.js, globals.css |

## Limits

- Overrides change text and theme only. Page structure and routes still come from code.
- The heading font applies wherever the site uses the `font-display` class. Headings that use the default font follow the body font.
- Corner radius applies to the `rounded-xl` size. Other radius sizes keep their values.
- Container width applies to the shared page container (`.container-page`). Other width classes keep their values.
- The brand gradient is rebuilt from the chosen brand and accent colours. Its middle stop uses the brand colour.
- The built-in palette in the web file is generated from the API file. Regenerate it when `DEFAULT_PALETTE` changes.
