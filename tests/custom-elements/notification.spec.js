import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

const NOTIFICATION = `
  <blok-notification data-testid="notification">
    <p>Something happened.</p>
    <button type="button" data-testid="dismiss">Dismiss</button>
    <button type="submit" data-testid="submit">Submit</button>
    <button type="reset" data-testid="reset">Reset</button>
    <button data-testid="no-type">No type</button>
  </blok-notification>
`

test.beforeEach(async ({ page }) => {
  await loadBlok(page, NOTIFICATION)
})

test("a button of type button dismisses the notification", async ({ page }) => {
  const notification = page.getByTestId("notification")

  await expect(notification).not.toHaveAttribute("dismissed")

  await page.getByTestId("dismiss").click()

  await expect(notification).toHaveAttribute("dismissed", "")
})

for (const kind of ["submit", "reset", "no-type"]) {
  test(`a ${kind} button does not dismiss the notification`, async ({ page }) => {
    await page.getByTestId(kind).click()

    await expect(page.getByTestId("notification")).not.toHaveAttribute("dismissed")
  })
}

test("dismissing sets the attribute rather than removing the element", async ({ page }) => {
  const notification = page.getByTestId("notification")

  await page.getByTestId("dismiss").click()

  // Fails if the element was removed, since the locator would not resolve.
  await expect(notification).toHaveAttribute("dismissed", "")
})
