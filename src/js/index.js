// BLOK's distributed JavaScript.  This is the entry point bundled into
// `dist/blok.js` (see tools/js/build-custom-elements.js).  It registers the
// custom elements and installs the invoker-commands polyfill for browsers
// (e.g. iOS 18 / WebKit) that lack the native `commandfor`/`command` API.
import "./custom-elements/index.js"
import { polyfillInvokerCommands } from "./invoker-commands.js"

polyfillInvokerCommands()
