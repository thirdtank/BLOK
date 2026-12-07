import BaseCustomElement from "./BaseCustomElement"
import ButtonGroup from "./ButtonGroup"
import ConstraintViolationMessage from "./ConstraintViolationMessage"
import ConstraintViolationMessages from "./ConstraintViolationMessages"
import Form from "./Form"
import I18nTranslation from "./I18nTranslation"
import I18nMessage from "./I18nMessage"
import Instrumentation from "./Instrumentation"
import Notification from "./Notification"
import RangeValue from "./RangeValue"
import Tabs from "./Tabs"

/**
 * Entry point for defining all elements with one call.
 *
 * @see BaseCustomElement
 */
class BLOKCustomElements {
  /** Defines all BLOK custom elements. */
  static defineAll() {
    I18nTranslation.define() // MUST be first
    ButtonGroup.define()
    ConstraintViolationMessage.define()
    ConstraintViolationMessages.define()
    Form.define()
    I18nMessage.define()
    Instrumentation.define()
    Notification.define()
    RangeValue.define()
    Tabs.define()
  }
}


export {
  BaseCustomElement,
  ButtonGroup,
  ConstraintViolationMessage,
  ConstraintViolationMessages,
  Form,
  I18nTranslation,
  I18nMessage,
  Instrumentation,
  Notification,
  RangeValue,
  Tabs,
  BLOKCustomElements
}
