# Accessibility

BLOK is intended to be accessible, but it is not always easy to account for every possible situation.

## High Level Values

* Accessible UIs are desired and ideally accessible from design and build, not bolted on later.
* Other locales than US English and other writing systems are part of accessibility.
* Browser defaults are assumed accessible.
* The wrong approach to an accessibilty issue is worse than no approach. 

## Tactical Approach

Given the values, here is how BLOK is approaching accessibility:

Assumptions:

* BLOK's users are assumed to use `aria-`, `role`, and other accessibility attributes correctly and
consistently.  Thus, you cannot apply the styling of an `<h3>` to a `<div>` unless both `role='heading'`
and `aria-level'` are present.
* BLOK assumes no redundant use of `aria-`, `role`, and other accessibility attributes.  If an  element's accessible name is accurate, no `aria-label` should be used.
* All necessary accessibilty attributes are present when HTML is served - no JS library adds them after
the fact.

Given these assumptions, BLOK will:

* Avoid custom controls where possible. BLOK's `<select>` and other fields are the browser-provided
controls, with modifications (as opposed to hiding then browser's controls and re-creating them).
* Assume that the presence of technically unnecessary attributes like `aria-label` indicates something
useful about the element's contents. For example, a `<button>` with an `aria-label` is assumed to contain
only an icon, thus BLOK can style it accordintly.
* Locating elements inside another element for the purposes of styling will be done via semantic and
accessible means first.  For example, helper text in a form field is located by `<small>`. A replacement
legend inside a `<fieldset>` is located *only* if that `<fieldset>` contains `aria-labeled-by`.
* Animations are to be avoided wherever possible.
* All text should have accessible contrast.


BLOK is a moving target currently, so there may be areas where BLOK is falling short.
