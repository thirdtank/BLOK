# Customizing the Design System

BLOK's design system is heavily algorithmic.  There are few hand-crafted values. Most of the actual
design tokens are derived from key base properties. For example, the modular scale for font sizing is
based on a base size and a ratio.

The most straightforward way to customize BLOK's design system to meet your needs is to modify the base
properties.

The [custom properties documentation](/docs/properties/index.html) shows all custom properties that make up the design system.  

Properties can be thought of as being in one of three categories with respect to custoomization:

* **Recommended** - properties that you are encouraged to change to fit your app or site's design.
  They are marked like so:

  ### `--brand-base` <div class="customization-recommendation customization-recommended">Recommend Override</div>

* **Discouraged** - properties derived from other properties should not be changed.  They
  are marked like so:

  ### `--fs-3` <div class="customization-recommendation customization-discouraged">Do Not Override</div>

* **OK** - properties that you can safely override if you need to.  They don't have any sort of badge.
  For example, `--bw-3`
  is the third step of the border width scale.  It's not derived, nor used for derivation,
  so you can change it if you need to.  In general, you should not need to change
  properties that are considered OK to customize, but doing so will not cause a problem.

For example, the sizings are exponential based on the third spacing, `--sp-3`.  `--sp-2` is half that
size, while `--sp-4` is double.  To adjust the spacing, you have three levers:

* `--sp-3`, the base size off of which the others are based.
* `--sp-ratio`, the factor used to determine the larger and smaller values.
* `--sp-7-ratio`, the factor used for `--sp-7` to prevent both it and `--sp-8` from being too large.

You can, of course, hand-craft each value if you need something more specific that cannot be derived
algorithmically. In that case, you are encouraged to modify **all** derived values to be consistent with
whatever your design goals are.

There are several properties you are encouraged to override, where the value BLOK provides is much more
arbitrary:

* The values `--brand-base` and `--brand-secondary-base` in [the palette](/docs/properties/palette.html)
* The [font families](/docs/properties/typography.html#font-families), you wish to use.
* The values `--body-font`, `--header-font`, and `--fs-monospace-tweak` from [the semantic properties](/docs/properties/semantic.html)


Here is a minimal example of what you may want to include in your app:

```css
:root {
  --ff-sans: "GeneralSans", sans-serif;
  --font-code: "MartianMono", var(--ff-mono);
  --brand-base: #15a5c0;
  --body-font: var(--ff-sans);
  --header-font: var(--ff-sans);
}
```

