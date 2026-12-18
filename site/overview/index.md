# Getting Started

If you are using [BrutRB](https://brutrb.com), BLOK is already set up in your app.  If you aren't using
Brut and would like to try it, you'll need to include it in your app's CSS and,  optionally, override
some custom properties.

## Installation

Using BLOK depends on how your website is built.

To try it right now, you can reference it via `unpkg`:

```html
<link rel="stylesheet"
      href="https://unpkg.com/@brutrb/blok/blok.css">
<script src="https://unpkg.com/@brutrb/blok/blok.js">
</script>
```

A better way to use it is to install the blok NPM module and arrange for your asset pipeline to bring it
in:

```
> npm install @brutrb/blok # or place into package.json
```

In a CSS file that is fed into your build system:
```css
@import "blok/dist/blok.css";
```

And in a `.js` file input to your build system:

```javascript
import { BLOKCustomElements } from "@brutrb/blok"

BLOKCustomElements.defineAll()
```

You can also install BLOK and copy the `blok.css` and `blok.js` into your app.

## Use Components

BLOK applies styles to raw elements that are inside a `.BLOK`:

```html preview
<div class="BLOK">
  <button>BLOK-styled button</button>
</div>
```

BLOK provides progressive enhancement via custom elements.  This notififation is dismissable if
JavaScript is enabled. If it isn't, not only is it not dismissable, but the button to dismiss it won't be
shown.

```html preview
<blok-notification role="alert">
  <span role="img" aria-label="stop sign">🛑</span>
  <strong>Couldn't save your data.</strong>
  <p>
    There are one or more errors in the data you provided,
    please see the fields below for more information on each issue.
  </p>
  <button type="button" aria-label="Dismiss">✖️</button>
</blok-notification>
```

BLOK uses the accessible and standard attributes you should use to locate elements.  Without
`role="alert"`, this isn't a notification and won't be styled that way:

```html preview
<blok-notification>
  Couldn't save your data
</blok-notification>
```

BLOK also supports utility classes mapped to a design system if you want to design your own components:

```html preview
<div role="alert"
     class="bg-orange-300 br-5">
  Couldn't save your data
</div>
```

You can also achieve this in CSS, leveraging the same design tokens as the utility class:

```html preview
<style>
.orange[role="alert"] {
  --notification-br: var(--br-5);
  --notification-bg-color: light-dark(
                             var(--orange-300),
                             var(--orange-800)
                            );
}
</style>
<div role="alert" class="orange">
  Couldn't save your data
</div>
```


