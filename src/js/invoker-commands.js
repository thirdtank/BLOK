// Minimal polyfill for the Invoker Commands API, i.e. the `commandfor` /
// `command` attributes on <button> that drive a target element such as a
// <dialog>.  For example:
//
//   <button commandfor="my-dialog" command="show-modal">Open</button>
//   <dialog id="my-dialog">...</dialog>
//
// WebKit / iOS 18 does not implement native invoker commands yet, so these
// buttons do nothing there.  This module restores that behaviour with a single
// delegated click listener, so markup written for the native API also works in
// browsers that lack it.  Chrome's native implementation is left untouched:
// we bail out when the feature is already present.

// `commandfor` reflects to the `commandForElement` IDL attribute.
const hasNativeInvoker = "commandForElement" in HTMLButtonElement.prototype

// Commands understood by the polyfill.  Each receives the resolved target
// element.  Optional-chained `showModal`/`close` keep us safe if the target
// is not actually a <dialog>.
const COMMANDS = {
  "show-modal": (dialog) => {
    if (!dialog.open) dialog.showModal?.()
  },

  "close": (dialog) => {
    if (dialog.open) dialog.close?.()
  },

  // Mirrors the native "request close" algorithm: fire a cancelable `cancel`
  // event and close only if it was not prevented.
  "request-close": (dialog) => {
    const cancelled = !dialog.dispatchEvent(
      new Event("cancel", { bubbles: false, cancelable: true })
    )
    if (!cancelled) dialog.close?.()
  }
}

export function polyfillInvokerCommands() {
  if (hasNativeInvoker) return

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented) return

    // The click may land on a child of the <button>, so use closest().
    const invoker = event.target.closest?.("[commandfor][command]")
    if (!invoker) return

    const command = invoker.getAttribute("command")
    const target = document.getElementById(invoker.getAttribute("commandfor"))
    if (!target) return

    const run = COMMANDS[command]
    if (!run) return

    // Also prevent e.g. a submit-type button from submitting its form.
    event.preventDefault()
    run(target)
  })
}
