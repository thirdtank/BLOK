import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

test("translation returns the value", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="greeting" value="Hello"></blok-i18n-translation>
  `)

  expect(await page.locator("blok-i18n-translation").evaluate((element) => element.translation())).toBe("Hello")
})

test("translation interpolates placeholders", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="greeting" value="Hello %{username}"></blok-i18n-translation>
  `)

  expect(await page.locator("blok-i18n-translation").evaluate((element, values) => element.translation(values), { username: "Pat" }))
    .toBe("Hello Pat")
})

test("translation replaces every occurrence of a placeholder", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="repeat" value="%{name} and %{name}"></blok-i18n-translation>
  `)

  expect(await page.locator("blok-i18n-translation").evaluate((element, values) => element.translation(values), { name: "Pat" }))
    .toBe("Pat and Pat")
})

test("translation leaves placeholders that have no value in place", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="partial" value="%{first} %{last}"></blok-i18n-translation>
  `)

  expect(await page.locator("blok-i18n-translation").evaluate((element, values) => element.translation(values), { first: "Pat" }))
    .toBe("Pat %{last}")
})

test("translation ignores values that have no placeholder", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="plain" value="Hello"></blok-i18n-translation>
  `)

  expect(await page.locator("blok-i18n-translation").evaluate((element, values) => element.translation(values), { username: "Pat" }))
    .toBe("Hello")
})

test("translation is blank when there is no value attribute", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="greeting"></blok-i18n-translation>
  `)

  expect(await page.locator("blok-i18n-translation").evaluate((element) => element.translation())).toBe("")
})

test("translation reflects a changed value attribute", async ({ page }) => {
  await loadBlok(page, `
    <blok-i18n-translation key="greeting" value="Hello"></blok-i18n-translation>
  `)
  await page.locator("blok-i18n-translation").evaluate((element) => {
    element.setAttribute("value", "Goodbye")
  })

  expect(await page.locator("blok-i18n-translation").evaluate((element) => element.translation())).toBe("Goodbye")
})
