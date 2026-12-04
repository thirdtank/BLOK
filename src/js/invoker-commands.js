import Logger from "./custom-elements/Logger"

const hasNativeInvoker = "commandForElement" in HTMLButtonElement.prototype

const COMMANDS = {
  "show-modal": (dialog) => {
    if (!dialog.open) dialog.showModal?.()
  },

  "close": (dialog) => {
    if (dialog.open) dialog.close?.()
  },

  "request-close": (dialog) => {
    const cancelled = !dialog.dispatchEvent(
      new Event("cancel", { bubbles: false, cancelable: true })
    )
    if (!cancelled) dialog.close?.()
  }
}

export function polyfillInvokerCommands() {
  const logger = Logger.forPrefix("invoker-shim")
  if (hasNativeInvoker) {
    return
  }

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented) {
      return
    }

    const invoker = event.target.closest?.("[commandfor][command]")
    if (!invoker) {
      return
    }

    const command = invoker.getAttribute("command")
    const target = document.getElementById(invoker.getAttribute("commandfor"))
    if (!target) {
      logger.warn(`commandFor='${target}' - no element with id ${target}`)
      return
    }

    const run = COMMANDS[command]
    if (!run) {
      logger.warn(`command='${command}' is not supported`)
      return
    }

    event.preventDefault()
    run(target)
  })
}
