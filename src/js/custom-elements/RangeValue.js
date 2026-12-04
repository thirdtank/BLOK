import BaseCustomElement from "./BaseCustomElement"

/**
 * Inserts a range, progress, or meter's value as its text content.
 *
 * @see category:progress-and-meter
 *
 * @customElement blok-range-value
 */
export default class RangeValue extends BaseCustomElement {
  static tagName = "blok-range-value"
  static observedAttributes = [
    "show-warnings",
  ];

  #updateValue = (event) => {
    this.textContent = event.target.value
  }
  #updateValueFromMutation = (mutations) => {
    if (mutations.length > 0) {
      const latestMutation = mutations[mutations.length - 1]
      if ( latestMutation.target.value && latestMutation.target.hasAttribute("value") ) {
        this.textContent = latestMutation.target.value
      }
      else {
        this.textContent = ""
      }
    }

  }

  update() {
    const element = this.#element()
    if (element) {
      this.textContent = element.value
      if (element.tagName === "INPUT") {
        element.addEventListener("input",this.#updateValue)
      }
      else {
        const observer = new MutationObserver(this.#updateValueFromMutation)
        observer.observe(element, {
          attributes: true,
          attributeFilter: ["value"]
        });
      }
    }
  }

  #element() {
    const label = this.closest("label")
    if (label) {
      const elements = label.querySelectorAll("input[type='range'],progress,meter")
      if (elements.length == 1) {
        return elements[0]
      }
      else if (elements.length == 0) {
        this.logger.warn("No <input type='range'>,<progress>, or <meter> inside the <label> containing this element - nothing to do")
      }
      else {
        this.logger.warn("Found %d <input type='range'>,<progress>, and/or <meter> elements inside the <label> containing this element - don't know which range to use",elements.length)
      }
    }
    else {
      this.logger.warn("No <label> containing this element - cannot locate range/meter/progress")
    }
    return null
  }

}
