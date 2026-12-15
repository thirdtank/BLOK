# Layers

BLOK is built on [layers](https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Styling_basics/Cascade_layers), to allow some control and organization.

The first line of BLOK is:

```css
@layer pre-blok, blok-base, blok-components, blok-utilities;
```

* `pre-blok` is used for this doc site and allows styles to exist subordinate to BLOK for e.g. migrating
an existing app or site.
* `blok-base` holds BLOK's reset and all custom properties/design tokens.
* `blok-components` holds all of BLOK's components, along with the custom properties they use or expose.
* `blok-utilities` hold BLOK's single-purpose utility classes.

Layer's may be of limited use to users of BLOK, but it does provide an explicit location and hierarchy
for all styles and properties.
