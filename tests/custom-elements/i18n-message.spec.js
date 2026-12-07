import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

test("renders the translation for its key, capitalized", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="greeting" value="hello there"></blok-i18n-translation>
    <blok-i18n-message data-testid="message" key="greeting"></blok-i18n-message>
  `)

  await expect(page.getByTestId("message")).toHaveText("Hello there")
})

test("renders nothing when the key attribute is missing", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="greeting" value="hello"></blok-i18n-translation>
    <blok-i18n-message data-testid="message"></blok-i18n-message>
  `)

  await expect(page.getByTestId("message")).toHaveText("")
})

test("renders nothing when no translation has the key", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-message data-testid="message" key="missing"></blok-i18n-message>
  `)

  await expect(page.getByTestId("message")).toHaveText("")
})

test("renders nothing when the translation has no value", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="greeting"></blok-i18n-translation>
    <blok-i18n-message data-testid="message" key="greeting"></blok-i18n-message>
  `)

  await expect(page.getByTestId("message")).toHaveText("")
})

test("renders the translation for a new key", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="greeting" value="hello"></blok-i18n-translation>
    <blok-i18n-translation key="farewell" value="goodbye"></blok-i18n-translation>
    <blok-i18n-message data-testid="message" key="greeting"></blok-i18n-message>
  `)
  await expect(page.getByTestId("message")).toHaveText("Hello")

  await page.getByTestId("message").evaluate((element) => {
    element.setAttribute("key", "farewell")
  })

  await expect(page.getByTestId("message")).toHaveText("Goodbye")
})
