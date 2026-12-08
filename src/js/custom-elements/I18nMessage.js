import BaseCustomElement from "./BaseCustomElement"
import RichString from "../junk-drawer/RichString"
import I18nTranslation from "./I18nTranslation"

/** Renders a translated message for a given key, handling all the needed interpolation based
 * on the existence of `<blok-i18n-translation>` elements on the page.
 *
 * When the `key` attribute has a value, this element will locate the `<blok-i18-translation>` element and call `translate`. Note that
 * interpolation is not supported.
 *
 * @attr {string} key - the i18n translation key to use.  It must map to the `key` of a `<blok-i18n-translation>` on the page or
 * the element will not render any text.
 *
 * @see I18nTranslation
 * @see category:i18n-translations
 * @see ConstraintViolationMessage
 *
 * @customElement blok-i18n-message
 */
class I18nMessage extends BaseCustomElement {
  static tagName = "blok-i18n-message"
  static observedAttributes = [
    "show-warnings",
    "key",
  ]

  _key = null

  keyChangedCallback({newValue}) {
    this._key = newValue
  }

  update() {
    if (!this._key) {
      this.logger.info("No key attribute, so can't do anything")
      return
    }

    const selector = `${I18nTranslation.tagName}[key='${this._key}']`
    const translation = document.querySelector(selector)
    if (!translation) {
      this.logger.info("Could not find translation based on selector '%s'",selector)
      return
    }

    this.textContent = this._textContent({translation})
  }

  _textContent({translation}) {
    return RichString.fromString(translation.translation(), {allowBlank: true }).capitalize().toString()
  }
}

export default I18nMessage
