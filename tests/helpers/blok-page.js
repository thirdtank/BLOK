import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BUNDLE_PATH = path.join(__dirname, "../../dist/blok.js")

/**
 * Loads a blank page containing `html`, then evaluates the built BLOK bundle so
 * every custom element is defined. Elements already in `html` are upgraded.
 *
 * The bundle is loaded as a module because that is how BLOK is published. No
 * CSS is loaded, so tests observe behaviour and DOM state only.
 *
 * @param {import("@playwright/test").Page} page - the page to load into
 * @param {string} html - markup to place in `<body>`
 * @returns {Promise<void>} resolves once the custom elements are defined
 */
export async function loadBlok(page, html = "") {
  if (!fs.existsSync(BUNDLE_PATH)) {
    throw new Error(`Missing ${BUNDLE_PATH}. Run bin/test, which builds the bundle first.`)
  }
  const bundle = fs.readFileSync(BUNDLE_PATH, "utf8")

  await page.setContent(`<!doctype html><html><head></head><body>${html}</body></html>`)
  await page.addScriptTag({
    content: `${bundle}\nBLOKCustomElements.defineAll()`,
    type: "module",
  })
}
