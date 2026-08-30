import BaseCustomElement from "./BaseCustomElement"

export default class Notification extends BaseCustomElement {
  static tagName = "blok-notification"
  static observedAttributes = [
    "show-warnings",
  ];

  #dismissListener = (event) => {
    this.setAttribute("dismissed","")
  }
  connectedCallback() {
    this.querySelectorAll("button[type='button']").forEach((button) => {
      button.addEventListener("click", this.#dismissListener)
    })
  }
}
