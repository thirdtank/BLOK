import BaseCustomElement from "./BaseCustomElement"
import RichString from "../junk-drawer/RichString"
// import AjaxSubmit from "./AjaxSubmit"
import ConstraintViolationMessages from "./ConstraintViolationMessages"

/** A web component that enhances a form it contains to make constraint validations
 * easier to manage and control.
 *
 * This provides two main features:
 *
 * * While the `:user-invalid` selector allows you to target inputs that have been interacted
 *   with (thus avoiding issues when using `:invalid`), this still creates the experience of a
 *   user tabbing off of a control and getting an error message.  If, instead, you only
 *   want to show these errors when a submit has been attempted, this element will
 *   set `submitted-invalid` on itself when that happens, thus allowing you to target invalid
 *   fields only after a submission attempt.
 * * You may wish to control the messaging of client-side constraint violations
 *   beyond what the browser gives you. Assuming you have generated a `<blok-cv-messages input-name="«input name»"></blok-cv-messasges>`, it will be populated with `<blok-cv>` elements for each client-side constraint violation, based on the {@link external:ValidityState} of the control.
 *
 * @fires blok:invalid Fired when any element is found to be invalid
 * @fires blok:valid Fired when no element is found to be invalid.  This should be reliable to know
 * when constraint violations have cleared.
 *
 * @example <caption>Basic Structure Required</caption>
 * <blok-form>
 *   <form ...>
 *     <label>
 *       <input type="text" required name="username">
 *       <blok-cv-messages input-name="username">
 *       </blok-cv-messages>
 *     </label>
 *     <div> <!-- container need not be a label -->
 *       <input type="text" required minlength="4" name="alias">
 *       <blok-cv-messages input-name="alias">
 *       </blok-cv-messages>
 *     </div>
 *     <button>Submit</button>
 *   </form>
 * </blok-form>
 * <!-- after a submit of this form, the HTML will effectively be as follows -->
 * <blok-form submitted-invalid>
 *   <form ...>
 *     <label>
 *       <input type="text" required name="username">
 *       <blok-cv-messages input-name="username">
 *         <blok-cv>This field is required</blok-cv>
 *       </blok-cv-messages>
 *     </label>
 *     <div> <!-- container need not be a label -->
 *       <input type="text" required minlength="4" name="alias">
 *       <blok-cv-messages input-name="alias">
 *         <blok-cv>This field is required</blok-cv>
 *       </blok-cv-messages>
 *     </div>
 *     <button>Submit</button>
 *   </form>
 * </blok-form>
 *
 * @attr {boolean} submitted-invalid - set by this element when the form is submitted. Does not trigger any behavior and can be used in CSS.
 * @see ConstraintViolationMessages
 * @see category:form-validations
 *
 * @customElement blok-form
 */
class Form extends BaseCustomElement {
  static tagName = "blok-form"
  static observedAttributes = [
    "submitted-invalid",
    "show-warnings",
  ]

  #markFormSubmittedInvalid = (event) => {
    this.setAttribute("submitted-invalid","")
  }
  #squelchBrowserUXAndUpdateValidity = (event) => {
    event.preventDefault()
    this.#updateValidity(event)
  }

  #updateValidity = (event) => {
    this.#updateErrorMessages(event)
  }
  #sendValid = () => {
    this.dispatchEvent(new CustomEvent("blok:valid"))
  }
  #sendInvalid = () => {
    this.dispatchEvent(new CustomEvent("blok:invalid"))
  }

  submittedInvalidChangedCallback() {}

  update() {
    const forms = this.querySelectorAll("form")
    if (forms.length == 0) {
      this.logger.warn("Didn't find any forms. Ignoring")
      return
    }
    forms.forEach( (form) => {
      Array.from(form.elements).forEach( (formElement) => {
        formElement.addEventListener("invalid", this.#markFormSubmittedInvalid)
        formElement.addEventListener("invalid", this.#squelchBrowserUXAndUpdateValidity)
        formElement.addEventListener("input", this.#updateValidity)
      })
      /* XXX: Resinstan once AjaxSubmit is brought back in, if at all
      form.querySelectorAll(AjaxSubmit.tagName).forEach( (ajaxSubmits) => {
        ajaxSubmits.addEventListener("blok:submitok", this.#sendValid)
        ajaxSubmits.addEventListener("blok:submitinvalid", this.#sendInvalid)
      })
      */
    })
  }

  #updateErrorMessages(event) {
    const element = event.target
    let constraintViolationMessages = []
    if (element.name && element.form) {
      const selector = `${ConstraintViolationMessages.tagName}[input-name='${element.name}']`
      constraintViolationMessages = element.form.querySelectorAll(selector)
      if (constraintViolationMessages.length == 0) {
        const label = element.closest("label")
        if (label) {
          constraintViolationMessages = label.querySelectorAll(`${ConstraintViolationMessages.tagName}:not([input-name])`)
        }
      }
      if (constraintViolationMessages.length == 0) {
        this.logger.warn(`Did not find any elements matching ${selector}, so no error messages will be shown`)
      }
    }
    else {
      if (element.name) {
        this.logger.warn("Element has a name (%s), but is not associated with any form.", element.name)
      }
      else {
        this.logger.warn("Element has a form, but has no name, which means we cannot locate %s by input-name", ConstraintViolationMessages.tagName)
      }
    }
    if (constraintViolationMessages.length == 0) {
      return
    }
    let anyErrors = false
    constraintViolationMessages.forEach( (errorLabel) => {
      if (element.validity.valid) {
        errorLabel.clearClientSideMessages()
      }
      else {
        anyErrors = true
        errorLabel.createMessages({
          validityState: element.validity,
          inputName: element.name
        })
      }
    })
    /* Only reflect invalidity to assistive tech (and via the `aria-invalid`
     * attribute) after an actual submission attempt.  Before then, hold back -
     * the :user-invalid visual state is similarly gated in CSS by the
     * `[submitted-invalid]` attribute. */
    if (this.hasAttribute("submitted-invalid")) {
      if (anyErrors) {
        element.setAttribute("aria-invalid","true")
        element.setAttribute("aria-errormessage",errorLabel.id)
      }
      else {
        element.removeAttribute("aria-invalid")
        element.removeAttribute("aria-errormessage")
      }
    }

    if (anyErrors) {
      this.#sendInvalid()
    }
    else {
      this.#sendValid()
    }
  }
}
export default Form
