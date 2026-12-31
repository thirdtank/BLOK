import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

const tabs = ({ restoreState = false } = {}) => `
  <blok-tabs${restoreState ? " tab-selection-pushes-and-restores-state" : ""}>
    <a role="tab" aria-selected="false" tabindex="-1" aria-controls="drafts-panel drafts-note" id="drafts-tab" href="?tab=drafts"><span>Drafts</span></a>
    <a role="tab" aria-selected="true"  tabindex="0"  aria-controls="inbox-panel"  id="inbox-tab"  href="?tab=inbox">Inbox</a>
    <button role="tab" aria-selected="false" tabindex="-1" aria-controls="spam-panel" id="spam-tab">Spam</button>
  </blok-tabs>
  <section role="tabpanel" id="inbox-panel"></section>
  <section role="tabpanel" id="drafts-panel" hidden></section>
  <section role="tabpanel" id="drafts-note" hidden></section>
  <section role="tabpanel" id="spam-panel" hidden></section>
`

test("selects the clicked tab and shows its panels", async ({ page }) => {
  await loadBlok(page, tabs())
  await page.locator("#drafts-tab span").click()

  await expect(page.locator("#inbox-tab")).toHaveAttribute("aria-selected", "false")
  await expect(page.locator("#inbox-tab")).toHaveAttribute("tabindex", "-1")
  await expect(page.locator("#drafts-tab")).toHaveAttribute("aria-selected", "true")
  await expect(page.locator("#drafts-tab")).toHaveAttribute("tabindex", "0")
  await expect(page.locator("#inbox-panel")).toHaveJSProperty("hidden", true)
  await expect(page.locator("#drafts-panel")).toHaveJSProperty("hidden", false)
  await expect(page.locator("#drafts-note")).toHaveJSProperty("hidden", false)
})

test("hides the panels of the previously selected tab", async ({ page }) => {
  await loadBlok(page, tabs())
  await page.locator("#drafts-tab").click()
  await expect(page.locator("#drafts-panel")).toHaveJSProperty("hidden", false)

  await page.locator("#spam-tab").click()

  await expect(page.locator("#drafts-panel")).toHaveJSProperty("hidden", true)
  await expect(page.locator("#drafts-note")).toHaveJSProperty("hidden", true)
  await expect(page.locator("#spam-panel")).toHaveJSProperty("hidden", false)
  await expect(page.locator("#spam-tab")).toHaveAttribute("aria-selected", "true")
})

test("does not follow a tab link", async ({ page }) => {
  await loadBlok(page, tabs())
  const urlBefore = page.url()

  await page.locator("#drafts-tab").click()

  expect(page.url()).toBe(urlBefore)
})

test("dispatches blok:tabselected when a tab is clicked", async ({ page }) => {
  await loadBlok(page, tabs())
  await page.evaluate(() => {
    window.selections = 0
    document.querySelector("blok-tabs").addEventListener("blok:tabselected", () => {
      window.selections++
    })
  })

  await page.locator("#drafts-tab").click()

  expect(await page.evaluate(() => window.selections)).toBe(1)
})

test("ignores elements with role=tab that are not links or buttons", async ({ page }) => {
  await loadBlok(page, `
    <blok-tabs>
      <a role="tab" aria-selected="true" tabindex="0" aria-controls="panel" id="real-tab" href="#">Real</a>
      <div role="tab" aria-selected="false" tabindex="-1" aria-controls="panel" id="fake-tab">Fake</div>
    </blok-tabs>
    <section role="tabpanel" id="panel"></section>
  `)

  await page.locator("#fake-tab").click()

  await expect(page.locator("#real-tab")).toHaveAttribute("aria-selected", "true")
  await expect(page.locator("#fake-tab")).toHaveAttribute("aria-selected", "false")
})

test("warns about a missing panel but still selects the tab", async ({ page }) => {
  await loadBlok(page, `
    <blok-tabs>
      <a role="tab" aria-selected="true" tabindex="0" aria-controls="panel" id="first-tab" href="#">First</a>
      <a role="tab" aria-selected="false" tabindex="-1" aria-controls="panel missing-panel" id="second-tab" href="#">Second</a>
    </blok-tabs>
    <section role="tabpanel" id="panel"></section>
  `)

  await page.locator("#second-tab").click()

  await expect(page.locator("#second-tab")).toHaveAttribute("aria-selected", "true")
  await expect(page.locator("#panel")).toHaveJSProperty("hidden", false)
})

test("pushes the tab into the URL when state restoration is enabled", async ({ page }) => {
  await loadBlok(page, tabs({ restoreState: true }))
  await page.locator("#drafts-tab").click()

  expect(await page.evaluate(() => ({ search: location.search, tabId: history.state.tabId })))
    .toEqual({ search: "?tab=drafts", tabId: "drafts-tab" })
})

test("reports the selected tab in blok:tabselected", async ({ page }) => {
  await loadBlok(page, tabs())
  await page.evaluate(() => {
    window.selection = null
    document.querySelector("blok-tabs").addEventListener("blok:tabselected", (event) => {
      window.selection = event.detail?.tabId
    })
  })

  await page.locator("#drafts-tab").click()

  expect(await page.evaluate(() => window.selection)).toBe("drafts-tab")
})

test("restores the previously selected tab when navigating back, including all the way to the start", async ({ page }) => {
  await loadBlok(page, tabs({ restoreState: true }))
  await page.locator("#drafts-tab").click()
  await expect(page.locator("#drafts-tab")).toHaveAttribute("aria-selected", "true")

  await page.goBack()

  await expect(page.locator("#drafts-tab")).toHaveAttribute("aria-selected", "false")
  // tab selected on render
  await expect(page.locator("#inbox-tab")).toHaveAttribute("aria-selected", "true")
})

test("restores the first tab when navigating back to the start if nothing was initially selected explicitly", async ({ page }) => {
  await loadBlok(
    page,
`
  <blok-tabs tab-selection-pushes-and-restores-state>
    <button role="tab" aria-selected="false" tabindex="-1" aria-controls="spam-panel" id="spam-tab">Spam</button>
    <a role="tab" aria-selected="false" tabindex="-1" aria-controls="drafts-panel drafts-note" id="drafts-tab" href="?tab=drafts">Drafts</a>
    <a role="tab" aria-selected="false"  tabindex="0"  aria-controls="inbox-panel"  id="inbox-tab"  href="?tab=inbox">Inbox</a>
  </blok-tabs>
  <section role="tabpanel" id="inbox-panel"></section>
  <section role="tabpanel" id="drafts-panel" hidden></section>
  <section role="tabpanel" id="drafts-note" hidden></section>
  <section role="tabpanel" id="spam-panel" hidden></section>
  `
  )
  await page.locator("#drafts-tab").click()
  await expect(page.locator("#drafts-tab")).toHaveAttribute("aria-selected", "true")

  await page.goBack()

  await expect(page.locator("#drafts-tab")).toHaveAttribute("aria-selected", "false")
  // first tab on render
  await expect(page.locator("#spam-tab")).toHaveAttribute("aria-selected", "true")
})

