import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

// `class="drop-down"` is significant to ButtonGroup; the data-testid attributes
// are only here so the tests can locate elements.
const BUTTON_GROUPS = `
  <blok-button-group data-testid="outer">
    <details class="drop-down" data-testid="first">
      <summary>First</summary>
      <blok-button-group data-testid="first-group">
        <button type="button" data-testid="first-button">Do it</button>
      </blok-button-group>
    </details>
    <details class="drop-down" data-testid="second">
      <summary>Second</summary>
      <blok-button-group data-testid="second-group">
        <button type="button" data-testid="second-button">Do it</button>
      </blok-button-group>
    </details>
    <button type="button" data-testid="outer-button">Outside</button>
  </blok-button-group>

  <blok-button-group data-testid="separate">
    <details class="drop-down" data-testid="third">
      <summary>Third</summary>
      <blok-button-group data-testid="third-group">
        <button type="button" data-testid="third-button">Do it</button>
      </blok-button-group>
    </details>
  </blok-button-group>
`

test.beforeEach(async ({ page }) => {
  await loadBlok(page, BUTTON_GROUPS)
})

test("clicking a button in the drop-down closes it", async ({ page }) => {
  await page.getByTestId("first").locator("summary").click()
  await expect(page.getByTestId("first")).toHaveJSProperty("open", true)

  await page.getByTestId("first-button").click()

  await expect(page.getByTestId("first")).toHaveJSProperty("open", false)
})

test("clicking a button elsewhere in the group closes the open drop-down", async ({ page }) => {
  await page.getByTestId("first").locator("summary").click()
  await expect(page.getByTestId("first")).toHaveJSProperty("open", true)

  await page.getByTestId("outer-button").click()

  await expect(page.getByTestId("first")).toHaveJSProperty("open", false)
})

for (const [openedSecond, openedFirst] of [["first", "second"], ["second", "first"]]) {
  test(`opening the ${openedSecond} drop-down closes the ${openedFirst} drop-down`, async ({ page }) => {
    await page.getByTestId(openedFirst).locator("summary").click()
    await expect(page.getByTestId(openedFirst)).toHaveJSProperty("open", true)

    await page.getByTestId(openedSecond).locator("summary").click()
    await expect(page.getByTestId(openedSecond)).toHaveJSProperty("open", true)

    await expect(page.getByTestId(openedFirst)).toHaveJSProperty("open", false)
  })
}

test("opening a drop-down in another button group leaves this group's drop-down open", async ({ page }) => {
  await page.getByTestId("first").locator("summary").click()
  await expect(page.getByTestId("first")).toHaveJSProperty("open", true)

  await page.getByTestId("third").locator("summary").click()

  await expect(page.getByTestId("third")).toHaveJSProperty("open", true)
  await expect(page.getByTestId("first")).toHaveJSProperty("open", true)
})
