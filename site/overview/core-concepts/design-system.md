# Design System & Tokens

BLOK provides a design system and tokens that represent a common but small set of values for various
attributes of your app: font sizes, widths, spacings, etc.

BLOK is not designed around doing all of your styling inside an HTML file, however it does make it easy
to do *design* inside an HTML file.  BLOK has a design system, embodied by a set of design tokens
available as CSS custom properties.  These properties are then used to define both components (discussed
later) and utility classes.  For example, `ma-3` creates a margin on all sides using
`var(--sp-3)` as the size.

This means you can do design inside the browser using utilty classes.  You can certainly ship your app in
this state, but you can also use these as a reference to codify your design in CSS using the design
tokens.

If you need to set property values that are not part of the provided design tokens, that's fine, you can
use CSS either directly or by defining additional design tokens for your app.  The idea, however, is that
the existing design tokens are sufficient for almost all of your needs.

