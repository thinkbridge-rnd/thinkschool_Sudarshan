# QuoteUI design system

Read this before you style a new page or component. The goal is that a new page (Login, Register, Profile, Settings, ...) looks finished using **only existing classes and tokens**, with little or no component CSS.

## 1. Where things live

```
src/styles.css               entry point; imports the layers below, in this order
src/styles/tokens.css        design tokens: colors, type, spacing, radius, shadow, motion, icons; light and dark themes
src/styles/base.css          reset and element defaults (body, headings, links, focus ring, .sr-only, reduced motion)
src/styles/layout.css        app shell (.app-header, .app-main, ...) and layout primitives (.page, .stack, .cluster, .split)
src/styles/components.css    reusable UI: .btn, .card, .field/.input, .state, .alert, .badge, .skeleton, .quote
src/app/**/x.component.css   ONLY layout unique to that component (keep it a few lines)
src/index.html               web fonts (Lora and Inter from Google Fonts), theme-color
```

**Rules**
1. Never write a raw color, font size, spacing or radius value in a component. Use `var(--token)`.
2. Look for an existing class before you write CSS. If a pattern appears twice, move it into `components.css`.
3. Components use **semantic** tokens (`--color-text`, `--color-primary`), never palette primitives (`--teal-700`).
4. New global layers (for example `utilities.css`) are added to `src/styles.css` after `components.css`.

## 2. Design choices

**Audience**: people who read, write and share quotes. The interface should feel like good paper and ink: calm, warm and unhurried, and it should step back so the words come first.

| Role | Light | Dark | Why |
|---|---|---|---|
| Background (`--color-bg`) | `#faf6ef` warm paper | `#1b1917` | Off-white cuts glare in long reading. Warm tones feel inviting, not clinical. |
| Surface (`--color-surface`) | `#fffdf8` | `#24211e` | Cards lift slightly off the page. |
| Text (`--color-text`) | `#2a2622` ink | `#ece5da` | Softer than pure black/white, while staying high contrast (14:1). |
| Muted text | `#6b6158` | `#a9a094` | Authors and metadata (5.6:1 or higher). |
| Primary (`--color-primary`) | `#2e5e5a` deep teal | `#86bdb3` | Blue-green reads as calm, trustworthy and focused. Used for actions and selection. |
| Accent (`--color-accent`) | `#a85a30` terracotta | `#e2a47e` | A warm, creative, human touch. Used sparingly: eyebrows, quote marks, the author dash, the selected-item bar. |
| Danger | `#9e3b2f` | `#f2968a` | A muted red, so errors stay clear without alarming. |

Every text/background pair meets WCAG AA (4.5:1). Input borders meet 3:1. Dark mode follows `prefers-color-scheme` automatically, because only the semantic tokens change.

**Typography**
- **Lora** (serif) for quotes and headings. It was designed for reading on screens, and it gives a literary, bookish feel. The italic is used for featured quotes.
- **Inter** (sans) for UI controls, labels and metadata. It is neutral and stays legible at small sizes.
- A fluid modular scale of about 1.25 (`--text-xs` … `--text-3xl`). Reading line height is 1.7 (`--leading-reading`) and line length is 65ch (`--measure`).
- Fallbacks (Georgia / system-ui) keep the app usable offline. To self-host the fonts, replace the `<link>` in `index.html` with the `@fontsource` packages; no other change is needed.

**Shape and space**: a 4px spacing scale (`--space-1` … `--space-8`), generous rounding (`--radius-lg` on cards, pill-shaped buttons) and soft, warm shadows.

## 3. Layout

The app shell in `app.ts` provides the header, `<main class="app-main container">` and the footer. A page component renders inside `main`:

```html
<section class="page">                         <!-- or "page page--narrow" for forms -->
  <header class="page-header">
    <span class="page-header__eyebrow">Account</span>
    <h1>Settings</h1>
    <p class="page-header__lead">One sentence on what this page is for.</p>
  </header>
  ...content...
</section>
```

| Class | Use |
|---|---|
| `.stack` (`--sm`, `--lg`) | Vertical spacing between children. Set `--stack-gap` to customise. |
| `.cluster` (`--between`) | Horizontal row that wraps: toolbars, button groups, pagers. |
| `.split` | Main content plus a side panel. It is one column below 900px. |
| `.sticky-panel` | A side panel that stays in view on desktop. |
| `.container` | Centred, max 72rem, responsive side padding. |

**Breakpoints**: the layout is mobile-first. `900px` is the single layout breakpoint (it switches to two columns). Type and padding scale fluidly with `clamp()`, so there are no breakpoints for those.

Add nav links to `.app-nav` in `app.ts` when routing arrives, for example `<a class="btn btn--ghost" routerLink="/login">Sign in</a>`.

## 4. Components

| Class | Variants | Notes |
|---|---|---|
| `.btn` | `--primary`, `--secondary`, `--ghost`, `--danger`, `--sm`, `--block` | At least 40px tall. Use exactly one `--primary` per view. |
| `.card` | `--flat`, `--elevated`, `--interactive`, `--selected` | Put `--interactive` on a `<button>` or `<a>` for selectable rows. |
| `.field` > `.label` + `.input` | `.help-text`, `.error-text`, `aria-invalid="true"` | Wrap a field in `.search-field` to get the search icon. |
| `.state` | `--error`; children `.state__title` + `<p>` | Loading, empty and error placeholders inside content areas. |
| `.alert` | `--error`, `--success` | Form-level messages. |
| `.skeleton`, `.spinner` | | Loading placeholders. Prefer skeletons that match the final layout. |
| `.badge` | `--neutral` | Ids, counts, tags. |
| `.quote` > `.quote__text` + `.quote__author` | `--feature` | The author dash is added automatically. Use `<figure>`/`<blockquote>`/`<figcaption>`; inside buttons, use `<span>`. |
| `.list-plain`, `.divider`, `.text-muted`, `.sr-only` | | Utilities. |

**State pattern** (use this on every data view):

```html
@if (loading()) { skeletons with aria-busy="true" }
@else if (error(); as message) { <div class="state state--error" role="alert"> ... retry button ... </div> }
@else if (empty) { <div class="state"><p class="state__title">Nothing here yet</p><p>Hint for what to do.</p></div> }
@else { content }
```

## 5. Example: a future Login page

No component CSS is needed:

```html
<section class="page page--narrow">
  <header class="page-header">
    <span class="page-header__eyebrow">Welcome back</span>
    <h1>Sign in</h1>
  </header>
  <form class="card card--elevated stack">
    <div class="alert alert--error" role="alert">Invalid email or password.</div>
    <div class="field">
      <label class="label" for="email">Email</label>
      <input class="input" id="email" type="email" autocomplete="email" />
    </div>
    <div class="field">
      <label class="label" for="password">Password</label>
      <input class="input" id="password" type="password" autocomplete="current-password" />
      <span class="help-text">At least 8 characters.</span>
    </div>
    <button class="btn btn--primary btn--block" type="submit">Sign in</button>
    <p class="text-muted">New here? <a href="/register">Create an account</a></p>
  </form>
</section>
```

## 6. Accessibility checklist

- One `:focus-visible` ring, defined in `base.css`. Never remove outlines.
- Interactive rows are real links (`<a routerLink>`) with `aria-current` for the open one, or `<button>` elements with `aria-pressed`.
- Use `role="alert"` on errors and `aria-busy` on loading regions. Put `aria-live` on content that changes.
- Touch targets are at least 40px. Motion is disabled under `prefers-reduced-motion`.
- Check any new color pair for 4.5:1 contrast (3:1 for borders and large text).

## 7. Changing the theme

- **Re-brand**: edit the palette primitives and semantic tokens in `tokens.css`. Nothing else needs to change.
- **Add a token**: add it to `tokens.css` (and to the dark block if it is a color), then use it through `var()`.
- **Manual light/dark toggle (future Settings page)**: copy the dark block into `:root[data-theme='dark']`, then set `document.documentElement.dataset.theme`.
