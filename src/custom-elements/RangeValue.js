import BaseCustomElement from "./BaseCustomElement"

/* 
 * Inserts a range's value as its text content.
 */
export default class RangeValue extends BaseCustomElement {
  static tagName = "blok-range-value"
  static observedAttributes = [
    "show-warnings",
  ];

  #updateValue = (event) => {
    this.textContent = event.target.value
  }

  update() {
    const label = this.closest("label")
    if (label) {
      const ranges = label.querySelectorAll("input[type='range']")
      if (ranges.length == 1) {
        const range = ranges[0]
        this.textContent = range.value
        range.addEventListener("input",this.#updateValue)
      }
      else {
        if (ranges.length == 0) {
          this.logger.warn("No <input type='range'> inside the <label> containing this element - nothing to do")
        }
        else {
          this.logger.warn("Found %d <input type='range'> elements inside the <label> containing this element - don't know which range to use",ranges.length)
        }
      }
    }
    else {
      this.logger.warn("No <label> containing this element - cannot locate range input")
    }
  }
}
