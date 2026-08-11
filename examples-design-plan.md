# Inline Examples for Docs — Design Plan

Status: **proposal / design discussion**. No implementation yet.

Goal: allow inline example HTML/CSS for utilities (and eventually components) to
appear in the generated docs, authored inline via an `@example` directive in the
CSS comments — while (a) keeping the shown code equal to "what you'd actually
write with BLOK", (b) preventing large values from blowing out the screen, and
(c) avoiding duplicated scaffolding across many examples.

## The core idea: three separate layers per example

The difficulty comes from conflating three genuinely different kinds of code.
Model them explicitly:

1. **Lesson** — the canonical, copyable HTML/CSS a user would actually write with
   BLOK. This is the *only* thing shown in the code block, and the only
   per-property content.
2. **Scaffold** — markup/CSS needed to make the effect legible (sibling boxes for
   `flex`, visible backgrounds for spacing, etc.). Rendered but *not* shown.
3. **Frame** — pure presentation constraints to stop blowout (height cap, scroll,
   containment) and to keep docs styling out of previews. Applies to *every*
   preview, never authored per-example. Implemented with a scrolling `.preview`
   div + an `@scope` boundary — no iframes.

The rendered preview is `frame( scaffold( lesson ) )`; the code block shows
`lesson` only.

The "no duplicate code" goal falls out of this: **keep only the lesson inline in
the CSS comment; factor scaffold and frame into shared, named, reusable assets
composed at build time.** The lesson is irreducible; everything else is shared.

## Authoring syntax (inline)

Reuse the existing `@rule` grammar plus a markdown fence for the body:

```css
/* Establishes a flex container.
 *
 * @example:layout=row
 * ```html
 * <div class="flex gap-3">
 *   <div>One</div>
 *   <div>Two</div>
 *   <div>Three</div>
 * </div>
 * ```
 */
.flex { display: flex; }
```

- `@example` introduces an example; the following fenced block is its body.
- Params: `@example:layout=row:height=sm` (which shared scaffold to wrap with; an
  optional height hint). **`layout` is required** — there is no default layout for
  now, since it isn't yet clear what a sensible default would be, and examples are
  effectively write-once, so explicit is better than a surprising fallback.
- Params do **not** inherit across levels: an `@example` at a more specific level
  fully replaces the inherited one (including its `layout`), so every `@example`
  names its own `layout`.
- Repeatable — multiple `@example` blocks per rule.
- Support a `css` fence too (goes into the preview's `<style>` and is shown) for
  utilities/components that need custom CSS using tokens.

The reader sees pure BLOK code; the `row` layout is what decorates it.

## Handling scaffold without a second copy

Three mechanisms, in order of preference:

1. **Named layouts that decorate their slot generically.** A layout renders the
   lesson into a slot and styles it from the outside — e.g. `row` puts a visible
   outline/padding on the slot's direct children so flex/grid effects are
   obvious. The lesson code stays 100% BLOK; no helper classes leak into the
   snippet, and the cosmetic CSS lives once in the layout.

   ```
   src/site/examples/layouts/row.html
   src/site/examples/layouts/stack.html
   ```

2. **Inline hidden scaffold** for genuine one-offs, via markers that render but
   are stripped from the shown code:

   ```html
   <!-- docs:hide -->
   <style>.demo { --cols: 3 }</style>
   <!-- /docs:hide -->
   <div class="grid">…</div>
   ```

   This keeps a *single runnable unit* — the shown snippet is derived by removing
   hidden regions, so you never maintain a "run" copy and a "show" copy.

3. **External example file** for anything large: `@example:file=flex-basic.html`,
   so big examples don't bloat CSS comments.

Lead with #1 (kills the most duplication); keep #2 for rare cases.

## Providing element dimensions (the `box` layout)

Some utilities have no intrinsic size to show — an empty `<div class="ba">`
(border) or `<div class="br-3">` (radius) is zero height, so the effect is
invisible. Dimensions are **scaffold**, not lesson: the lesson stays
`<div class="ba"></div>`, and a named `box` layout gives the slotted element a
size from the outside.

```html
<!-- src/site/examples/layouts/box.html -->
<div class="demo-box">{{slot}}</div>
```

```css
/* shared, scoped preview styling — authored once */
.demo-box > * {
  min-block-size: var(--size-4);   /* gives empty divs height */
  min-inline-size: var(--size-5);
  padding: var(--sp-3);
  background: var(--panel);        /* faint fill so the box region reads */
}
```

`.demo-box > *` targets the lesson's root element(s), so `<div class="ba">` gets a
real box and the border becomes a visible rectangle. Border color comes for free:
utilities like `.ba` leave `border-color` at `currentColor`, which resolves to
BLOK's base text color inside the preview (the `@scope` boundary keeps docs text
colors from bleeding in).

Elements that already have intrinsic size use a plain layout — e.g. the `bn`
example is a `<button>` with a label, so it uses `@example:layout=plain` rather
than `box`. **The layout is always named explicitly and chosen per example based
on what the element needs.**

## Reuse one example across a scale/group: the `{class}` placeholder

Scales duplicate the same example shape across many classes (`br-0`…`br-pill` are
all `<div class="{class}"></div>`). Author the example **once on the
`@scale`/`@group` comment**, with a `{class}` placeholder the build substitutes
with each class in that scale:

```css
/* Border radius. ...
 *
 * @scale:border-radius
 * @example:layout=box
 * ```html
 * <div class="{class}"></div>
 * ```
 */
.br-0    { border-radius: 0; }
/* ... */
.br-pill { border-radius: 999px; }
```

The build already knows each rule and its class name under the scale, so it
expands the template into **one example per class** — no per-rule `@example`.

### Resolution hierarchy

Examples resolve most- to least-specific; each level's template can use `{class}`
and expands over the rules beneath it:

1. **Rule-level `@example`** — overrides one class.
2. **Scale/group-level `@example`** — default for all classes in the scale/group.
3. **Category/page-level `@example`** — default for the whole page.

The page-level default is the biggest deduper: `border.css` has ~13 radius
sub-scales (`border-top-radius`, `br-tr`, `br-bl`, …) all with the identical
`<div class="{class}"></div>` shape, so a single `@example` on the
`@category:borders` comment covers them all. Write a narrower `@example` only
where something differs.

### Special forms override the layout

A few members of a scale need different scaffolding — `br-pill` wants a wide box,
`br-100` a square — so those override at the rule level (e.g.
`@example:layout=box-wide`) while the rest of the scale uses the shared default.

## Rendering: stacked, not a gallery

Expanded scale/group examples render as **individual example blocks stacked
vertically down the page**, in scale order — each with its own preview and its own
one-line lesson code (`<div class="br-0"></div>`, `<div class="br-1"></div>`, …).
Stacking (rather than a side-by-side gallery) lets you scroll and compare adjacent
steps directly, and keeps each variant's copyable code right next to its preview.

## The frame: blowout + bleed (no iframes)

Iframes were tempting only for CSS isolation, but they're heavy, ick, and need JS
to size (which `docs.md` forbids). It turns out the two jobs the frame must do
split apart, and neither needs an iframe for the common case.

### Blowout → a scrolling `<div>`

The preview is a plain `<div class="preview">` with `max-height` +
`overflow: auto`, so `fs-6` just scrolls. Add `contain: layout paint` so the
preview becomes the containing block and traps `position: fixed`/absolute
examples instead of letting them escape to the viewport. This fully solves
blowout with no iframe and no JS. Optional `height=sm|md|lg` hint maps to
token-based `max-height` caps.

### Bleed *in* (docs `styles.css` → example)

blok.css is already global on the page, so a bare-`<div>` example gets BLOK's real
base styles for free — desired. `styles.css` only scopes its styling under
`article p`, `article a`, `article h1/h2/h3`, `article code`, `article pre`, so it
only distorts examples that use those *semantic text elements*.

- **Structural utilities** (flex, spacing, borders, dimensions, layout,
  positioning) are just `<div>`s with classes → untouched by `styles.css`. The
  scrolling div alone renders them faithfully. This is the ~90% case.
- **Text-heavy examples** (typography especially) are the ~10% that bleeds. Fix it
  with one boundary: `@scope (article) to (.preview)` in `styles.css`, so docs
  styling stops at the preview edge while global blok.css still applies inside.
  This is a real isolation boundary in the normal DOM, consistent with BLOK's
  already-modern baseline (`oklch`, `light-dark`, `color-mix`, relative color).

### Bleed *out* (example CSS → docs page)

Handled by construction, not isolation:

- No raw `<style>` allowed in inline examples.
- Scaffold cosmetics live in the named layout's stylesheet, authored scoped to
  `.preview`.
- The occasional `css` fence is auto-scoped at build time — prefix its selectors
  with the preview's unique id (or wrap in `@scope (#preview-x)`) — so it cannot
  leak globally.

### The one residual edge: responsive demos

A div can't fake a narrow *viewport* width, so `@media`-based responsive behavior
can't be shown faithfully in a div (only container-query width). This is the sole
case where an iframe is genuinely more faithful. Treat it as out of scope for now;
if it ever matters, reach for an iframe **only** for those specific examples, not
as the default.

## On-disk layout

```
src/site/examples/
  preview.css            # the frame: max-height/overflow scroll, contain, swatch helpers — once
  layouts/
    row.html             # slot-decorating scaffolds — once each, reused
    stack.html
    plain.html           # no decoration (for elements with intrinsic size)
  files/                 # optional external lesson files for big examples
```

Composition at build:

```
<figure>
  <div class="preview">           # scrolling, contained frame
    layout(slot = lesson + inlineSetup)
  </div>
  <pre><code> lesson only </code></pre>
</figure>
```

`preview.css` is loaded once by the docs pages (alongside `blok.css` and
`styles.css`); it is not re-linked per example.

## Build / parser changes required

- Extend the comment parser: recognize `@example` + params, and capture the
  following fenced block(s). Today `@`-rules are single-line; add a block concept.
- **Whitespace caveat:** `normalizeComment()` currently strips the leading `* `
  framing and trims — indentation *inside* fenced example bodies must be
  preserved, so example extraction has to be framing-aware and non-trimming.
- New assembler module: resolves the named layout, injects the lesson into its
  slot, strips hide-regions for the shown snippet, gives each preview a unique id,
  auto-scopes any `css` fence to that id, and runs the shown code through the
  existing `highlight.js`.
- Emit a `<figure>` containing a `.preview` div + the code block (semantic,
  styleable from `styles.css`).
- Add `@scope (article) to (.preview)` to `styles.css`, and add `preview.css`
  (blowout + containment) to the docs page `<head>`.

## Generalizes to components later

Components need multi-element lesson code and their own CSS more often — the same
`lesson` + `css` fence + `layout` + `frame` model covers that unchanged. Design
the assembler to be category-agnostic now.

## Decisions (confirmed)

1. **Frame = scrolling `.preview` div + `@scope` boundary.** No iframes, except
   possibly for future `@media` responsive demos (out of scope for now).
2. **Named slot-decorating layouts** are the primary scaffold mechanism;
   inline hidden markup is the fallback for one-offs.
3. **Dimensions are scaffold via a `box` layout**; the layout is chosen per
   example based on what the element needs (`box` for bare divs, `plain` for
   elements with intrinsic size).
4. **Inline lesson by default, external file opt-in** for big examples.
5. **Syntax:** `@example:key=value` params + markdown fences, consistent with the
   existing `@rule` grammar. **`layout` is required** (no default layout), and
   params do not inherit across levels — each `@example` fully replaces the one it
   overrides and names its own `layout`.
6. **Scale/group/category-level examples** with a `{class}` placeholder and a
   rule > scale/group > category resolution hierarchy.
7. **Rendering is stacked** (one example block per class, top to bottom), not a
   gallery.

### Still open

- Should an example be able to show **custom CSS using tokens** (a shown `css`
  fence), or is HTML-with-classes the only form to support initially?

## Next step

If this shape is approved, turn it into a concrete spec: directive grammar,
`preview.css` contents, a couple of starter layouts, and the parser/assembler
plan — before touching any code.
