import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

test("shows the value of a range input in its label", async ({ page }) => {
  await loadBlok(page, `
    <label>
      <input type="range" value="5">
      <blok-range-value data-testid="value"></blok-range-value>
    </label>
  `)

  await expect(page.getByTestId("value")).toHaveText("5")
})

test("updates when the range input changes", async ({ page }) => {
  await loadBlok(page, `
    <label>
      <input type="range" value="5">
      <blok-range-value data-testid="value"></blok-range-value>
    </label>
  `)
  await page.locator("input").evaluate((element) => {
    element.value = "42"
    element.dispatchEvent(new Event("input"))
  })

  await expect(page.getByTestId("value")).toHaveText("42")
})

test("shows the value of a progress element in its label", async ({ page }) => {
  await loadBlok(page, `
    <label>
      <progress value="0.5"></progress>
      <blok-range-value data-testid="value"></blok-range-value>
    </label>
  `)

  await expect(page.getByTestId("value")).toHaveText("0.5")
})

test("updates when the progress value attribute changes", async ({ page }) => {
  await loadBlok(page, `
    <label>
      <progress value="0.5"></progress>
      <blok-range-value data-testid="value"></blok-range-value>
    </label>
  `)
  await page.locator("progress").evaluate((element) => {
    element.setAttribute("value", "0.75")
  })

  await expect(page.getByTestId("value")).toHaveText("0.75")
})

test("clears when the progress value attribute is removed", async ({ page }) => {
  await loadBlok(page, `
    <label>
      <progress value="0.5"></progress>
      <blok-range-value data-testid="value"></blok-range-value>
    </label>
  `)
  await page.locator("progress").evaluate((element) => {
    element.removeAttribute("value")
  })

  await expect(page.getByTestId("value")).toHaveText("")
})

test("ignores inputs that are not ranges", async ({ page }) => {
  await loadBlok(page, `
    <label>
      <input type="text" value="typed">
      <blok-range-value data-testid="value"></blok-range-value>
    </label>
  `)

  await expect(page.getByTestId("value")).toHaveText("")
})

test("ignores labels containing more than one range control", async ({ page }) => {
  await loadBlok(page, `
    <label>
      <input type="range" value="1">
      <progress value="0.5"></progress>
      <blok-range-value data-testid="value"></blok-range-value>
    </label>
  `)

  await expect(page.getByTestId("value")).toHaveText("")
})

test("does nothing outside a label", async ({ page }) => {
  await loadBlok(page, `
    <input type="range" value="5">
    <blok-range-value data-testid="value"></blok-range-value>
  `)

  await expect(page.getByTestId("value")).toHaveText("")
})

test("updates when a range input's value attribute changes", async ({ page }) => {
  await loadBlok(page, `
    <label>
      <input type="range" value="5">
      <blok-range-value data-testid="value"></blok-range-value>
    </label>
  `)
  await page.locator("input").evaluate((element) => {
    element.setAttribute("value", "42")
  })

  await expect(page.getByTestId("value")).toHaveText("42")
})
