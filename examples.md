# Authoring Documentation Examples

The reference docs are generated from the CSS source. Alongside the prose in each
comment, you can embed **live previews** that render real markup styled by the
utility being documented. There are two kinds:

- **`@example`** — renders once for **each rule** (class), with `{class}`
  expanded to that class. Use it to show a single utility in action.
- **`@overview`** — renders once for a whole **`@group`/`@scale`**, repeating a
  row template across every member class. Use it for a compact, at-a-glance view
  of an entire scale (e.g. every font size stacked, or every width as a bar).

Component pages (`src/css/components/*.css`) use the same `@example` blocks, but
**in place**: they render in source order alongside the surrounding Markdown
(rather than being grouped after it). Markup there is literal (no `{class}`
placeholder), and each preview is wrapped in a `<blok-docs-component-example>`
element (its canvas carries the `BLOK` class) that includes an always-on dark/light
toggle — so the example body needs no `BLOK` wrapper and can be toggled between light
and dark without affecting the page's own scheme.

All example/overview blocks are parsed in `src/js/examples.js` and stripped out
of the comment before the normal doc/`@`-rule parser runs, so they never leak
into the prose.

---

## `@example`

Declare it inside a doc comment, followed immediately by a fenced code block:

```css
/* Center-aligned text.
 *
 * @example:layout=container
 * ```html
 * <p class="{class}">Hello!</p>
 * ```
 */
.tc {
  text-align: center;
}
```

The fenced body is the "lesson" markup. It is wrapped in the named **layout**,
the placeholders are expanded, and a preview + highlighted source are emitted
under the rule.

### Placeholders

| Placeholder     | Expands to                                                  |
| --------------- | ----------------------------------------------------------- |
| `{class}`       | the rule's class name, e.g. `tc`                            |
| `{class-mono}`  | the class name wrapped in `<code>…</code>`                  |
| `{class-base}`  | the class name with its last `-segment` removed, e.g. `bg-brand-50` → `bg-brand` (useful as a row label in an `@overview` grid) |

### Where an example is resolved from

A rule doesn't need its own `@example`. When building each rule, the most
specific example wins, searched in this order:

1. the **rule** comment,
2. its **section** comment (`@group` / `@scale`),
3. the **page** comment (`@category`).

Params never merge across levels — the winning `@example` is used as-is. This is
why a whole category can share one example (declared on the `@category` comment)
while individual rules override it as needed.

---

## `@overview`

Declared on a **`@group`** or **`@scale`** comment only (it errors anywhere
else). It renders **once**, directly under the section heading, and its body is a
**row template** repeated for every class in that section:

```css
/* The modular scale of font sizes.
 *
 * @scale:font-size
 * @overview:layout=stack
 * ```
 * <div class="{class}">{class-mono} The quick brown fox</div>
 * ```
 */
```

This produces one row per member (`f-0` … `f-9`), each styled by its own class.
The same placeholders (`{class}`, `{class-mono}`) apply per row. Only the single
template is shown as source (in a collapsible **Markup** disclosure), since
repeating every expanded row would be noise.

`@overview` and `@example` compose: a scale can show a compact overview at the
top **and** keep per-class examples below.

### Grouping into labelled rows

By default an overview is a flat list of its members. Add `group=base` to instead
group consecutive members that share a **base** (everything before the last
`-segment`) into rows, each wrapped as:

```html
<div class="overview-row">
  <span class="overview-row-label">bg-brand</span>
  <div class="overview-row-items"> … the expanded item template … </div>
</div>
```

The base name is emitted as real text **once per row** (not once per member), so
layouts can render a per-row label without any per-cell markup. A single header
row (`overview-row overview-head`) is also emitted, labelling each column with
its **step** (the last `-segment`, e.g. `300`). A reader crosses the row label
(base) with a column (step) to form the full class name.

The colour palette overviews use this: `bg-brand-50 … bg-brand-950` becomes one
`bg-brand` row of eleven swatches, under a header row of `50 … 950`.

Overview previews grow to their full content height (they opt out of the
fixed-height, scrollable preview box that per-class examples use).

---

## `@omit`

Drop `@omit` (on its own line) into a **rule's** doc comment to leave that rule
out of the rendered output entirely — no heading, CSS, or example is emitted for
it. It's for classes that are already covered by a section `@overview`, so the
page isn't cluttered by one section per step of a long scale.

```css
/** Fourth step of the scale, two steps larger than the body font.
 * @omit
 */
.f-4 {
  font-size: var(--fs-4);
}
```

An omitted rule is still a member of its section, so a `@overview` on the
group/scale continues to include it. (In the font-size scale, `f-1`…`f-9` are
omitted individually because the `stack` overview already shows them all.)

`@omit` only applies to a rule — using it on a `@group`/`@scale` or the
top-level `@category` comment fails the build.

---

## Parameters

Params are colon-separated `key=value` pairs after the annotation, e.g.
`@example:layout=box:setup=prose:height=sm`.

| Param     | Applies to          | Meaning                                                        |
| --------- | ------------------- | ------------------------------------------------------------- |
| `layout`  | both (required)     | Which layout template wraps the markup (see below).           |
| `setup`   | both (optional)     | One or more layout modifiers, comma-separated.                |
| `group`   | `@overview` only    | `group=base` wraps members sharing a base into labelled rows.  |
| `height`  | `@example` only     | Preview box height: `sm`, `md`, or `lg`.                      |
| fence tag | both (optional)     | The info string after ` ``` ` sets the source language (default `html`). |

A `setup` is only valid on a layout that opts in (its template contains a
`{{setupClass}}` slot); using `setup` on a layout that doesn't accept it errors.

---

## Layouts

Layout templates live in `src/js/examples/layouts/*.html`. Each is a tiny
wrapper with a `{{slot}}` (where the markup goes) and, optionally, a
`{{setupClass}}` slot. Their scaffolding styles live in the `pre-blok` layer of
`src/js/examples/preview.css`, so the utility being demonstrated always wins over
the rig.

| Layout        | Use for                                                              | Accepts `setup` |
| ------------- | ------------------------------------------------------------------- | :-------------: |
| `box`         | General-purpose: a wrapping row of labelled boxes.                  | ✔ |
| `container`   | Text / block-level demos where the root fills the width (align, indent). | ✔ |
| `flex-items`  | **All** flex demos: the root is the flex container; children render as boxes. | ✔ |
| `sizing`      | A single box that resizes with width/height/min/max utilities.     | ✔ |
| `block-size`  | A fixed-height frame for height / `max-height` clipping.           | — |
| `inline-flow` | An inline demo object inside a paragraph.                          | — |
| `overflow`    | Overflow behaviour on a small box or a line of text.              | ✔ |
| `ellipsis`    | Text truncation.                                                   | — |
| `measure`     | Line-length / measure demos.                                       | — |
| `stack`       | **Overview**: a vertical list, one row per class in a scale.       | ✔ |
| `ramp`        | **Overview**: stacked, labelled bars sized by a width/height utility. | ✔ |

## Setups

A setup adds an `example--<name>` class to the layout root; the rig styles it.
Setups are scoped per layout, so the same name can behave differently under
different layouts.

| Setup       | Layout(s)     | Effect                                                          |
| ----------- | ------------- | -------------------------------------------------------------- |
| `prose`     | `box`         | Children are block-level, for paragraph/text demos.           |
| `outlined`  | `box`         | Filled highlight box — good for opacity/appearance demos.     |
| `bordered`  | `box`         | Neutral panel box with a thick, high-contrast border, so border width/style/color/radius read clearly. |
| `flow`      | `flex-items`  | Container sizes to its content and sits in the text flow (distinguishes `flex` vs `inline-flex`). |
| `narrow`    | `flex-items`  | Constrains the flex container so `flex-wrap` / `nowrap` is demonstrable. |
| `tall`      | `flex-items`  | A taller surface, for `align-content` demos.                  |
| `gap`       | `flex-items`  | Drops item margins so a `gap` utility is what creates space.  |
| `dimension` | `sizing`      | Gives the box a visible min block-size.                        |
| `inline`    | `sizing`      | Renders the box as `inline-block`.                            |
| `spacing`   | `sizing`      | A `flow-root` container with an inline-block child.           |
| `inline`    | `overflow`    | A single line of overflowing text.                            |
| `block`     | `overflow`    | A block of overflowing text.                                  |

---

## Adding a new layout or setup

1. **Layout** — add `src/js/examples/layouts/<name>.html`:
   ```html
   <div class="example example-<name>{{setupClass}}">{{slot}}</div>
   ```
   (Omit `{{setupClass}}` if the layout won't accept setups.) Then add its
   scaffolding rules under `@layer pre-blok` in `src/js/examples/preview.css`.

2. **Setup** — add a `.example-<layout>.example--<name>` rule to `preview.css`.
   Keep rig styles minimal: they should provide *scaffolding* (backgrounds,
   grids, sizing frames) and never set the property a utility is meant to
   demonstrate — utilities live in a higher cascade layer and will win, but
   fighting them is confusing.

---

## Gotchas

- The fence must come immediately after the annotation (blank lines are OK).
- An unterminated fence, a missing `layout`, an unknown layout, or a `setup` on a
  layout that doesn't accept one all fail the build with a clear message.
- `@overview` only makes sense on a `@group`/`@scale` — it iterates that
  section's member classes.
- `@omit` only makes sense on a rule; an omitted rule is still counted as a
  section member for `@overview` iteration.
- Keep example markup small and representative; it is real HTML rendered on the
  page, styled by the actual `blok.css`.
