# Accessibility

BLOK is intended to be accessible, but it is not always easy to account for every possible situation.

## High Level Values

* Accessible UIs are desired and ideally built accessible.
* Other locales than US English and other writing systems are part of accessibility.
* Browser defaults are assumed accessible.
* It's better to not create a treatment for a specific accessibilty or locale concern than to create the wrong one.  *This is a compromise*.

## Tactical Approach

Given the values, here is how BLOK is approaching accessibility:

Assumptions:

* BLOK's users are assumed to use `aria-`, `role`, and other accessibility attributes correctly and
consistently.  Thus, you cannot apply the styling of an `<h3>` to a `<div>` unless both `role='heading'`
and `aria-level'` are present.
* Redundant use of `aria-`, `role`, and other accessibility attributes is assumed to not happen. For
example, it's assumed that if an element's accessible name is accurate, no `aria-label` would be used.
* All necessary accessibilty attributes are present when HTML is served - no JS library adds them as or
after the page loads.

Given these assumptions, BLOK will:

* Avoid custom controls where possible. BLOK's `<select>` and other fields are the browser-provided
controls, with modifications (as opposed to hiding then browser's controls and re-creating them).
* Assume that the presence of technically unnecessary attributes like `aria-label` indicates something
useful about the element's contents. For example, a `<button>` with an `aria-label` is assumed to contain
only an icon, thus BLOK can style it accordintly.
* Locating elements inside another element for the purposes of styling will be done via semantic and
accessible means first.  For example, helper text in a form field is located by `<small>`. A replacement
legend inside a `<fieldset>` is located *only* if that `<fieldset>` contains `aria-labeled-by`.
* Animations are to be avoided wherever possible.  When they are used, a request by the user agent to
reduce animations will *not* replace them with slow crossfades, but with instant transitions.
* All text should have accessible contrast.  Further contrast adjustments will be made only when BLOK is
stable.

