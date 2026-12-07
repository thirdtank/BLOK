import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const BUNDLE_PATH = path.join(__dirname, "../../dist/blok.js")

// Both URLs are served by page.route below, so no server or DNS lookup happens.
const PAGE_URL = "http://localhost/blok-test.html"
const BUNDLE_URL = "http://localhost/blok.js"

/**
 * Loads a page containing `html`, evaluates the built BLOK bundle, and defines
 * every custom element. Elements already in `html` are upgraded.
 *
 * The bundle is loaded as a real module over HTTP so that `window.BLOK` is the
 * module namespace: tests can reach static helpers such as
 * `BLOK.ConstraintViolationMessage.createElement` from `page.evaluate`. No CSS
 * is loaded, so tests observe behaviour and DOM state only.
 *
 * @param {import("@playwright/test").Page} page - the page to load into
 * @param {string} html - markup to place in `<body>`
 * @param {Object} [options]
 * @param {string} [options.head] - markup to place in `<head>`, e.g. a
 *   `<meta name="traceparent">` for elements that read one
 * @returns {Promise<void>} resolves once the custom elements are defined
 */
export async function loadBlok(page, html = "", { head = "" } = {}) {
  if (!fs.existsSync(BUNDLE_PATH)) {
    throw new Error(`Missing ${BUNDLE_PATH}. Run bin/test, which builds the bundle first.`)
  }
  const bundle = fs.readFileSync(BUNDLE_PATH, "utf8")

  // Playwright does not fail a test when the page throws: exceptions in event
  // listeners and custom element callbacks become `pageerror` events that
  // nobody is listening to. Log them instead, so a failure that only shows up
  // as a later assertion failure still prints the underlying error.
  page.on("pageerror", (error) => {
    console.log(`PAGE ERROR: ${error.message}\n${error.stack}`)
  })
  page.on("console", (message) => {
    if (message.type() === "error") {
      console.log(`CONSOLE ERROR: ${message.text()}`)
    }
  })

  await page.route(BUNDLE_URL, (route) => {
    route.fulfill({ contentType: "text/javascript", body: bundle })
  })
  await page.route(PAGE_URL, (route) => {
    route.fulfill({
      contentType: "text/html",
      body: `<!doctype html>
<html>
  <head>
    ${head}
  </head>
  <body>
    ${html}
    <script type="module">
      import * as BLOK from "/blok.js"
      window.BLOK = BLOK
      BLOK.BLOKCustomElements.defineAll()
    </script>
  </body>
</html>`,
    })
  })

  await page.goto(PAGE_URL)
}
