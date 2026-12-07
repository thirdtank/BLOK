import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

const BUTTON_GROUPS = `
  <blok-button-group id="outer">
    <details class="drop-down" id="first">
      <summary>First</summary>
      <blok-button-group id="first-group">
        <button type="button" id="first-button">Do it</button>
      </blok-button-group>
    </details>
    <details class="drop-down" id="second">
      <summary>Second</summary>
      <blok-button-group id="second-group">
        <button type="button" id="second-button">Do it</button>
      </blok-button-group>
    </details>
    <button type="button" id="outer-button">Outside</button>
  </blok-button-group>

  <blok-button-group id="separate">
    <details class="drop-down" id="third">
      <summary>Third</summary>
      <blok-button-group id="third-group">
        <button type="button" id="third-button">Do it</button>
      </blok-button-group>
    </details>
  </blok-button-group>
`

test.beforeEach(async ({ page }) => {
  await loadBlok(page, BUTTON_GROUPS)
})

test("clicking a button in the drop-down closes it", async ({ page }) => {
  await page.locator("#first summary").click()
  await expect(page.locator("#first")).toHaveJSProperty("open", true)

  await page.locator("#first-button").click()

  await expect(page.locator("#first")).toHaveJSProperty("open", false)
})

test("clicking a button elsewhere in the group closes the open drop-down", async ({ page }) => {
  await page.locator("#first summary").click()
  await expect(page.locator("#first")).toHaveJSProperty("open", true)

  await page.locator("#outer-button").click()

  await expect(page.locator("#first")).toHaveJSProperty("open", false)
})

for (const [openedSecond, openedFirst] of [["first", "second"], ["second", "first"]]) {
  test(`opening the ${openedSecond} drop-down closes the ${openedFirst} drop-down`, async ({ page }) => {
    await page.locator(`#${openedFirst} summary`).click()
    await expect(page.locator(`#${openedFirst}`)).toHaveJSProperty("open", true)

    await page.locator(`#${openedSecond} summary`).click()
    await expect(page.locator(`#${openedSecond}`)).toHaveJSProperty("open", true)

    await expect(page.locator(`#${openedFirst}`)).toHaveJSProperty("open", false)
  })
}

test("opening a drop-down in another button group leaves this group's drop-down open", async ({ page }) => {
  await page.locator("#first summary").click()
  await expect(page.locator("#first")).toHaveJSProperty("open", true)

  await page.locator("#third summary").click()

  await expect(page.locator("#third")).toHaveJSProperty("open", true)
  await expect(page.locator("#first")).toHaveJSProperty("open", true)
})
