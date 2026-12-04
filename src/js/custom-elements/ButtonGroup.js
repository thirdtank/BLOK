import BaseCustomElement from "./BaseCustomElement"

/**
 * A group of buttons that can be used in a variety of ways.  This adds dynamic behavior to try
 * close drop-downs when buttons are clicked.  Without JavaScript, a complex button group could get into
 * an odd visual state.
 *
 * @see category:button-groups
 *
 * @customElement blok-button-group
 */
export default class ButtonGroup extends BaseCustomElement {
  static tagName = "blok-button-group"
  static observedAttributes = [
    "show-warnings",
  ];

  #DETAILS_DROP_DOWN_SELECTOR = "details.drop-down"

  #closeDropDown = (event) => {
    const details = this.#dropdownDetailsElement()
    if (details) {
      details.open = false;
    }
  }

  #closeOtherDropDowns = (event) => {
    if (event.target.open) {
      const parentButtonGroup = event.target.closest(ButtonGroup.tagName)
      if (parentButtonGroup) {
        parentButtonGroup.querySelectorAll(this.#DETAILS_DROP_DOWN_SELECTOR).forEach( (details) => {
          if (details != event.target) {
            details.open = false
          }
        })
      }
    }
  }

  update() {
    const details = this.#dropdownDetailsElement()
    if (details) {
      details.addEventListener("toggle", this.#closeOtherDropDowns)
      this.querySelectorAll("button").forEach((button) => {
        button.addEventListener("click", this.#closeDropDown)
      })
      const parentButtonGroup = this.parentNode.closest(ButtonGroup.tagName)
      if (parentButtonGroup) {
        parentButtonGroup.querySelectorAll("button").forEach( (button) => {
          button.addEventListener("click", this.#closeDropDown)
        })
      }
    }
  }

  #dropdownDetailsElement() {
    return this.closest(this.#DETAILS_DROP_DOWN_SELECTOR)
  }
}
