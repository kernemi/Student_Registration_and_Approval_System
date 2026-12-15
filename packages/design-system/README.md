# @uniflow/design-system

Shared React UI vocabulary for the portal. Components are styled exclusively
with Tailwind CSS 4 utility classes; the package ships TypeScript source (and a
Vite library build in `dist/` for tooling) but **no stylesheet**.

## Components

| Export | Notes |
|---|---|
| `Button` | `primary` / `secondary` / `danger` variants, `loading` state |
| `Input` | label, hint, error; links `aria-describedby`, sets `aria-invalid` |
| `Card` | optional title, subtitle and header actions |
| `Modal` | dialog role, Escape/backdrop close, optional footer |
| `StatusBadge` | the 8 application statuses with a colour map |
| `Table` | sortable columns (string and numeric), empty state, caption |
| `Timeline` | ordered history with optional timestamps |

All exports and their prop types are re-exported from `src/index.ts`.
`APPLICATION_STATUSES`, `ApplicationStatus` and `statusLabel` come from the
`StatusBadge` module.

## Tailwind setup

Because the components carry Tailwind class names, the consuming app must:

1. install Tailwind CSS 4 and the `@tailwindcss/vite` plugin;
2. import Tailwind in its global stylesheet;
3. add this source directory to Tailwind's scan list, e.g. in
   `apps/portal/src/styles.css`:

```css
@import 'tailwindcss';
@source '../../../packages/design-system/src';
```

Without the `@source` entry Tailwind will not see the classes used here and the
components render unstyled.

## Build and test

```bash
npm run build -w @uniflow/design-system   # tsc --noEmit + vite library build
npm test -w @uniflow/design-system        # jsdom component tests
```

