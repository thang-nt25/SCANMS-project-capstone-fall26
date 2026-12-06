# Tailwind v4 styling

The web already uses `@tailwindcss/vite` in `vite.config.ts` and imports
`src/index.css` once from `src/main.tsx`. Keep this entry file: Tailwind v4
needs a CSS entry for its import, theme tokens, variants and animations.

Component declarations in this entry now use Tailwind `@apply`. Existing JSX
utility classes, selectors, responsive media queries and rule order are retained.
Do not move these rules into a cascade layer without a separate visual review:
their existing unlayered precedence is part of the current application behavior.

Native declarations intentionally retained:

- Custom properties for design tokens and Tailwind theme configuration.
- 76 animation-step declarations inside `@keyframes`: Tailwind rejects `@apply`
  inside keyframes. Removing or rewriting these would risk losing animations.

The one-time `migrate-index-tailwind.cjs` migration converted 9,754 declarations.
It compiles the original and migrated input with the installed Tailwind compiler
and compares the complete ordered CSS AST. Only whitespace around commas outside
quoted strings is normalized; selectors, values, at-rule conditions, declaration
order and `!important` must match before it writes the source. A source backup and
comparison report are saved under `.tmp/tailwind-index-20261205`.

The production build after migration produced the same JS/CSS bytes as the
previous production build, including `index-DORHCitD.css`. The source-only update
was synchronized to the active server release without restarting containers.

Files under `public/reference/css` are static reference assets, not additional
React application stylesheets. They were retained to preserve reference pages.
Third-party stylesheets and embedded third-party content were not rewritten.

The separate `Mobile` application uses React Native/Expo styles. It does not
import this CSS entry. This migration does not introduce browser Tailwind into
native components or change their behavior. Mobile web uses the same compiled
responsive CSS as desktop web.
