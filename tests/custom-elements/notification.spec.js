import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

const NOTIFICATION = `
  <blok-notification id="notification">
    <p>Something happened.</p>
    <button type="button" id="dismiss">Dismiss</button>
    <button type="submit" id="submit">Submit</button>
    <button type="reset" id="reset">Reset</button>
    <button id="no-type">No type</button>
  </blok-notification>
`

test.beforeEach(async ({ page }) => {
  await loadBlok(page, NOTIFICATION)
})

test("a button of type button dismisses the notification", async ({ page }) => {
  const notification = page.locator("#notification")

  await expect(notification).not.toHaveAttribute("dismissed")

  await page.locator("#dismiss").click()

  await expect(notification).toHaveAttribute("dismissed", "")
})

for (const id of ["submit", "reset", "no-type"]) {
  test(`a ${id} button does not dismiss the notification`, async ({ page }) => {
    await page.locator(`#${id}`).click()

    await expect(page.locator("#notification")).not.toHaveAttribute("dismissed")
  })
}

test("dismissing sets the attribute rather than removing the element", async ({ page }) => {
  const notification = page.locator("#notification")

  await page.locator("#dismiss").click()

  // Fails if the element was removed, since the locator would not resolve.
  await expect(notification).toHaveAttribute("dismissed", "")
})
