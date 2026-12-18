# Progress Enhancement

BLOK provides a limited set of JavaScript-powered behavior. This behavior is implemented by custom
elements (AKA Web Components).  This allows BLOK to be progressively enhanvced without any framework
dependency beyond BLOK itself.

For example, BLOK's notifications are styled based on the existence of `role="status"` on an element.  If
that element is a `blok-notification`, and that element contains a button, the button is not visible
**unless JavaScript is enabled**.  In that case, the button will dismiss the notification.

No JavaScript, no behavior, but also no implication of behavior that doesn't exist.

```html preview
<blok-notification role="status">
  Everything is OK.
  <button type="button">Dismiss</button>
</blok-notification>
```
