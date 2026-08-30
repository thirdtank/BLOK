import BaseCustomElement from "./BaseCustomElement"

/* 
 * A dismissable notification.  Any button of type "button" found inside
 * will be used to dismiss the notification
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
