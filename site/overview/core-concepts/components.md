# Components

BLOK provides many basic components that are pre-styled in a minimalist accessible way.  These are almost
all available on naked elements inside a container with the `BLOK` CSS class:

```html
<button>Click</button>   <!-- browser default style -->
<div class="BLOK">
  <button>Click</button> <!-- BLOK style -->
</div>
```

BLOK provides most of the components you would need to build most UIs for a web app.  Forms, layout,
text, etc are all included.  These components are based on the design system by using the included
design tokens.

These components themselves use custom properties that you can override to create your own tweaked
components.  For example, you can make a green "success" button:

```html
<html>
  <head>
    <style>
    .success-button {
        --button-color: var(--green-100);
        --button-bg-color: var(--green-700);
        --button-br: 999px;
    }
    </style>
  </head>
  <body clas="BLOK">
    <button class="success-button">Success!</button>
  </body>
</html>
```

BLOK's utility classes also work to modify default components.

BLOK also keys its styles off of attributes related to accessibility where possible.  For example, there
is no `<div class="notification">...</div>` in BLOK.  Notifications are keyed off of the standard ARIA
roles "status" or "alert":

```html
<div role="alert">OH NOES!</div>
```

If look and feel (or behavior) cannot be determined from element or standard attributes alone, BLOK will
use custom elements (if dynamic behavior is needed), or CSS classes.
