// A behavior-only, light-DOM custom element that makes a BLOK notification
// dismissable.
//
// The element does not create a shadow root: all of BLOK's notification styles
// target light-DOM children through scoped CSS, and this element only adds the
// dismissal behavior on top.
//
// Any `<button type="button">` inside the element is treated as the dismiss
// trigger. Clicking it sets the `dismissed` attribute on the element; the CSS
// (`blok-notification[dismissed]`) hides it in response. The button itself
// starts hidden and is only revealed once the element is defined (via the
// `:defined` pseudo-class in notifications.css), so it stays invisible without
// JS.

const dismiss = (element) => {
  element.setAttribute("dismissed", "")
}

export class BlokNotification extends HTMLElement {
  connectedCallback() {
    this.querySelectorAll("button[type='button']").forEach((button) => {
      button.addEventListener("click", () => {
        dismiss(this)
      })
    })
  }
}
