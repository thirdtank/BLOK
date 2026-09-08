# Customizing BLOK (TODO: REWRITE)

BLOK is intentionally not a theme engine. It does not try to let you reimagine
buttons, inputs, or dialogs into arbitrary shapes. What it does provide is
three clean, escalating ways to make BLOK fit your app, each with a different
reach.

## 1. Global theme: the design tokens

The foundation of BLOK is its design tokens - the palette, typography, and
spacing scales declared in the base layer. These are the values you are meant
to change *globally*, at `:root`. Components consume them, so changing a token
flows through every component.

```css
:root {
  --brand-base: #15a5c0;
  --brand-secondary-base: #c03a15;
  --ff-sans: "GeneralSans", sans-serif;
  --body-font: var(--ff-sans);
  --header-font: var(--ff-sans);
  --header-fw: 600;
  --header-fw-strong: 800;
  --fs-base: 1rem;
  --fs-ratio: 1.25;
}
```

Because BLOK's palette and typography scales are *derived* from these few
roots, this is the bulk of what most apps need: pick a brand color, pick your
fonts, and BLOK re-skins itself in both light and dark mode.

## 2. Reskinning a component: the paint properties

Each component also exposes a small set of *paint* properties - its colors,
border, radius, and type. These keep BLOK's structure and behavior (a button
still looks pressable, an input still looks sunken) while letting you change
its surface.

Set them per-instance to make a variant:

```html
<button class="warn-button">Delete thing</button>
```

```css
.warn-button {
  --button-bg-color: var(--amber-600);
  --button-color: var(--amber-50);
  --button-bc: var(--amber-800);
  --button-br: var(--br-1);
  --button-fs: var(--fs-1);
}
```

The active and disabled states derive from these same values, so the variant
behaves correctly without any extra work. See the "Custom Properties" section
for the per-component lists (buttons, inputs, selects, fields, notifications,
dialogs, tags, tabs, and progress each have their own group).

### Or build your own, BLOK-like component

If a built-in component truly doesn't fit, you can build a sibling that merely
*matches* BLOK by consuming its tokens - no component paint properties needed:

```css
.my-control {
  background-color: var(--gray-50);
  color: var(--gray-950);
  border: 1px solid var(--gray-950);
  border-radius: var(--br-3);
  font-size: var(--fs-2);
  font-weight: 500;
}
```

This is the same recipe the utility classes use, and it keeps your custom
component consistent with BLOK's look without leaning on any internal value.

## 3. Reusing BLOK's look: the shared internals

Some of BLOK's visual identity - most importantly the raised 3-D shadow that
makes things look pressable - is shared across components and available for you
to reference when you build your own:

```css
.my-card {
  box-shadow: var(--shadow-box-shadow);
}
```

These shared internals are *reuse*, not customization: reference them, but do
not override them. If you need a different shadow, build your own from the
semantic colors rather than redefining BLOK's.

## What BLOK deliberately does not configure

BLOK's identity is not a configuration surface. There is no
`--button-engine: flat`, and you cannot swap the pressed 3-D button for a
2-D hover one. Buttons are raised and pressable; inputs are sunken; links are
underlined. Those choices are BLOK, so an app styled with BLOK is still
recognizably BLOK - which is the point.
