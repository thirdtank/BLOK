import fs from "fs"
import { test, expect } from "@playwright/test"
import Ajv2020 from "ajv/dist/2020.js"
import { loadBlok } from "../helpers/blok-page.js"

const TRACEPARENT = "fake-traceparent"
const INSTRUMENTATION_URL = "/__brut/instrumentation"

const body = (url = INSTRUMENTATION_URL) => `
  <blok-instrumentation${url ? ` url="${url}"` : ""}></blok-instrumentation>
  <main><h1>Instrumented</h1><p>Some content to paint.</p></main>
`

const validate = new Ajv2020({ allowUnionTypes: true }).compile(
  JSON.parse(
    fs.readFileSync(
      new URL("../../schemas/browser-instrumentation.schema.json", import.meta.url),
      "utf8"
    )
  )
)

const traceparentMeta = (traceparent = TRACEPARENT) =>
  traceparent ? `<meta name="traceparent" content="${traceparent}">` : ""

async function capturePayloads(page) {
  const payloads = []
  await page.route(`**${INSTRUMENTATION_URL}`, async (route) => {
    const request = route.request()
    payloads.push({
      method: request.method(),
      headers: request.headers(),
      body: JSON.parse(request.postData()),
    })
    await route.fulfill({ status: 204 })
  })
  return payloads
}

async function sendPayload(page) {
  const payloads = await capturePayloads(page)
  await loadBlok(page, body(), { head: traceparentMeta() })
  await page.evaluate(() => dispatchEvent(new Event("pagehide")))
  await expect.poll(() => payloads.length).toBe(1)
  return payloads[0]
}

test("posts the payload with the page's traceparent", async ({ page }) => {
  const payload = await sendPayload(page)

  expect(payload.method).toBe("POST")
  expect(payload.headers["content-type"]).toBe("application/json")
  expect(payload.headers["traceparent"]).toBe(TRACEPARENT)
  expect(payload.body.schemaVersion).toBe("blok-instrumentation/v1")
  expect(validate(payload.body), JSON.stringify(validate.errors, null, 2)).toBe(true)
})

test("sends only one payload", async ({ page }) => {
  const payloads = await capturePayloads(page)
  await loadBlok(page, body(), { head: traceparentMeta() })

  await page.evaluate(() => {
    dispatchEvent(new Event("pagehide"))
    dispatchEvent(new Event("pagehide"))
  })

  await expect.poll(() => payloads.length).toBe(1)

  await page.waitForTimeout(200)
  expect(payloads.length).toBe(1)
})

test("sends when the page becomes hidden", async ({ page }) => {
  const payloads = await capturePayloads(page)
  await loadBlok(page, body(), { head: traceparentMeta() })

  await page.evaluate(() => {
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" })
    document.dispatchEvent(new Event("visibilitychange"))
  })

  await expect.poll(() => payloads.length).toBe(1)
  expect(validate(payloads[0].body), JSON.stringify(validate.errors, null, 2)).toBe(true)
})

test("reports the document load in epoch milliseconds", async ({ page }) => {
  const payload = await sendPayload(page)
  expect(validate(payload.body), JSON.stringify(validate.errors, null, 2)).toBe(true)

  const documentLoad = payload.body.spans.find((span) => span.name === "browser.documentLoad")

  expect(documentLoad).toBeDefined()
  expect(documentLoad.kind).toBe("internal")
  expect(Number.isInteger(documentLoad.start_ms)).toBe(true)
  expect(Number.isInteger(documentLoad.end_ms)).toBe(true)
  expect(documentLoad.end_ms).toBeGreaterThanOrEqual(documentLoad.start_ms)

  // Performance timings are relative to timeOrigin; the payload must be epoch ms.
  const { timeOrigin, now } = await page.evaluate(() => ({ timeOrigin: performance.timeOrigin, now: Date.now() }))
  expect(documentLoad.start_ms).toBeGreaterThanOrEqual(Math.floor(timeOrigin))
  expect(documentLoad.end_ms).toBeLessThanOrEqual(now + 1000)

  const documentFetch = documentLoad.spans.find((span) => span.name === "browser.documentFetch")
  expect(documentFetch).toBeDefined()
  expect(documentFetch.kind).toBe("client")
  expect(Number.isInteger(documentFetch.start_ms)).toBe(true)

  expect(documentLoad.events.map((event) => event.name)).toContain("domContentLoaded")
})

test("names the resource after the browser", async ({ page }) => {
  const payload = await sendPayload(page)
  expect(validate(payload.body), JSON.stringify(validate.errors, null, 2)).toBe(true)

  const resource = payload.body.resource
  expect(resource["service.name"]).toMatch(/^browser-\S+$/)
  expect(resource["telemetry.sdk.name"]).toBe("blok-instrumentation")

  const { userAgent, language } = await page.evaluate(() => ({
    userAgent: navigator.userAgent,
    language: navigator.language,
  }))
  expect(resource["user_agent.original"]).toBe(userAgent)
  expect(resource["browser.language"]).toBe(language)
})

test("reuses the resource name across page loads", async ({ context, page }) => {
  const first = await sendPayload(page)

  const secondPage = await context.newPage()
  const second = await sendPayload(secondPage)

  expect(second.body.resource["service.name"]).toBe(first.body.resource["service.name"])
  await secondPage.close()
})

test("sends nothing without a url attribute", async ({ page }) => {
  const payloads = await capturePayloads(page)
  await loadBlok(page, body(null), { head: traceparentMeta() })

  await page.evaluate(() => dispatchEvent(new Event("pagehide")))
  await page.waitForTimeout(200)

  expect(payloads.length).toBe(0)
})

test("sends nothing without a traceparent", async ({ page }) => {
  const payloads = await capturePayloads(page)
  await loadBlok(page, body(), { head: traceparentMeta(null) })

  await page.evaluate(() => dispatchEvent(new Event("pagehide")))
  await page.waitForTimeout(200)

  expect(payloads.length).toBe(0)
})
