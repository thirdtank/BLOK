import { BLOKCustomElements, BaseCustomElement } from "./custom-elements/index.js"
import { polyfillInvokerCommands } from "./invoker-commands.js"

polyfillInvokerCommands()
export {
  BLOKCustomElements,
  BaseCustomElement
}
