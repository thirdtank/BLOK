# Getting Started

If you are using [BrutRB](https://brutrb.com), BLOK is already set up in your app.  If you aren't using
Brut and woulkd like to try it, you'll need to include it in your app's CSS and,  optionally, override
some custom properties.

## Installation

Using BLOK depends on how your website is built.

To try it right now, you can reference it via `unpkg`:

```html
< ... >
```

A better what to use it is to install the blok NPM module and arrange for your asset pipeline to bring it
in:

```
> npm install blok # or place into package.json
```

```css
/* Assumes your build script will find blok in node_modules */
@import "blok/dist/blok.css";
```

You can also install BLOK and copy the `blok.css` file into your app.

## Overview of BLOK

BLOK has four main parts:

* **Custom properties defining a design system and providing design tokens**.  Unlike Tailwind, BLOK provides a design system with a fixed number of values for spacing, fonts, etc. You can, of course, do anything you like with your CSS, but Blok is designed to give you the few values you need for most use cases.
* **Resets and Opinionated Overrides**. BLOK provides a basic "reset" that is made up of styles that address bugs or browser inconsistencies (such as setting `box-sizing`) and styles that are more opinionated and create a predictable and pleasing base set of styles that apply to elements without `class` attributes, such as setting a `font-size`, `line-height`, `letter-spacing`, and `font-weight` for each `<h#>` tag.
* **Components**. BLOK provides fully-formed components like buttons and form elements that use its design system and produce a pleasing-enough UI. The components should cover most needs.  Where possible, the components do not require JavaScript, but many components are custom elements that have JavaScript available for progressive enhancement.
* **Utilities**. BLOK also provides a limited number of utility classes, such as `fs-4`, `ma-2`, and `ttu` (which, respectively, set `font-size` to the fourth value in the scale, set the `margin:` to the second value and set `text-transform` to `uppercase`).  These utilities allow you to rapidly prototype aspects of your UI.  You can then leave your markup with all these single-purpose classes, or extract them to re-usable classes/custom elements in your CSS and HTML.

## Using BLOK day-to-day

Once you've set BLOK up, you should be able to use its components for most of your UI.  For needs where
BLOK's components do not provide a solution, you can use BLOK's utilties to rapidly design new components
specific to your app.

When you're happy with your new component, you can encapsulate it for re-use using your web framework's
templating system, or create CSS for it, based on a CSS class or custom element.  Custom elements are
recommended, because they are more obvious than, say, a `<div>`, and allow for progressive enhancement
with JavaScript later on.


