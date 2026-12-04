import BaseCustomElement from "./BaseCustomElement"

/**
 * A dismissable notification. Any button of type "button" found inside will be
 * used to dismiss the notification by setting the `dismissed` attribute. This is assumed
 * to be targeted by CSS to remove the element from the accessibility tree and visual
 * appearance.
 *
 * @attr {boolean} dismissed - set if this notification has been dismissed by the visitor.
 *
 * @see category:notifications
 *
 * @customElement blok-notification
 */
export default class Notification extends BaseCustomElement {
  static tagName = "blok-notification"
  static observedAttributes = [
    "show-warnings",
  ];

  #dismissListener = (event) => {
    this.setAttribute("dismissed","")
  }
  update() {
    this.querySelectorAll("button[type='button']").forEach((button) => {
      button.addEventListener("click", this.#dismissListener)
    })
  }
}
