// Activate all of BLOK's custom elements by registering them.
//
// Importing this module once defines every custom element shipped with BLOK.
// Each element file exports its class; registration is centralized here so
// there is a single, canonical place that lists what BLOK activates.

import { BlokNotification } from "./notification.js"

if (!customElements.get("blok-notification")) {
  customElements.define("blok-notification", BlokNotification)
}
