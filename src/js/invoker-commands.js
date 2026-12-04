import Logger from "./junk-drawer/Logger"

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

/**
 * Installs a small polyfill for the HTML button `commandfor`/`command`
 * attributes, which let a button open, close, or request-close a dialog. Native
 * support is used when present, so this only adds a click listener on browsers
 * without it.
 *
 * @see category:dialogs
 */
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
