import BaseCustomElement from "./BaseCustomElement"
import ButtonGroup from "./ButtonGroup"
import ConstraintViolationMessage from "./ConstraintViolationMessage"
import ConstraintViolationMessages from "./ConstraintViolationMessages"
import Form from "./Form"
import I18nTranslation from "./I18nTranslation"
import Message from "./Message"
import Notification from "./Notification"
import RangeValue from "./RangeValue"
import Tabs from "./Tabs"

class BLOKCustomElements {
  static defineAll() {
    ButtonGroup.define()
    ConstraintViolationMessage.define()
    ConstraintViolationMessages.define()
    Form.define()
    I18nTranslation.define()
    Message.define()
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
  Message,
  Notification,
  RangeValue,
  Tabs,
  BLOKCustomElements
}
