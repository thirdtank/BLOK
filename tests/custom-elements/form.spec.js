import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

const FORM = `
  <blok-form data-testid="blok-form">
    <form>
      <label>
        <input type="text" name="username" required>
        <blok-cv-messages input-name="username"></blok-cv-messages>
      </label>
      <label>
        <input type="text" name="alias" required minlength="4">
        <blok-cv-messages></blok-cv-messages>
      </label>
      <button type="submit">Submit</button>
    </form>
  </blok-form>
`

const setValue = (page, name, value) => {
  return page.locator(`input[name="${name}"]`).evaluate(
    (element, newValue) => {
      element.value = newValue
      element.dispatchEvent(new Event("input"))
    },
    value
  )
}

test("creates a client-side message for an invalid field", async ({ page }) => {
  await loadBlok(page, FORM)
  await setValue(page, "username", "")

  const messages = page.locator('blok-cv-messages[input-name="username"] blok-cv')

  await expect(messages).toHaveCount(1)
  await expect(messages).toHaveAttribute("key", "cv.cs.valueMissing")
  await expect(messages).toHaveAttribute("client-side", "")
})

test("clears messages when the field becomes valid", async ({ page }) => {
  await loadBlok(page, FORM)
  await setValue(page, "username", "")
  await expect(page.locator('blok-cv-messages[input-name="username"] blok-cv')).toHaveCount(1)

  await setValue(page, "username", "pat")

  await expect(page.locator('blok-cv-messages[input-name="username"] blok-cv')).toHaveCount(0)
})

test(
  "if there id no explicity <blok-cv-messages> for the input, locates one inside this input's label", 
  async ({ page }) => 
  {
    await loadBlok(page, FORM)
    await setValue(page, "alias", "")

    const messages = page.locator("label blok-cv-messages:not([input-name]) blok-cv")

    await expect(messages).toHaveCount(1)
    await expect(messages).toHaveAttribute("key", "cv.cs.valueMissing")
  }
)

test("scopes message lookup to the field's own form", async ({ page }) => {
  await loadBlok(page, `
    <blok-form>
      <form data-testid="one">
        <label>
          <input type="text" name="thing" required>
          <blok-cv-messages input-name="thing"></blok-cv-messages>
        </label>
      </form>
    </blok-form>
    <blok-form>
      <form data-testid="two">
        <label>
          <input type="text" name="thing" required>
          <blok-cv-messages input-name="thing"></blok-cv-messages>
        </label>
      </form>
    </blok-form>
  `)
  await page.locator('[data-testid="one"] input[name="thing"]').evaluate((element) => {
    element.value = ""
    element.dispatchEvent(new Event("input"))
  })

  await expect(page.locator('[data-testid="one"] blok-cv')).toHaveCount(1)
  await expect(page.locator('[data-testid="two"] blok-cv')).toHaveCount(0)
})

test("sets submitted-invalid when a submission is attempted", async ({ page }) => {
  await loadBlok(page, FORM)
  await page.getByRole("button", { name: "Submit" }).click()

  await expect(page.getByTestId("blok-form")).toHaveAttribute("submitted-invalid", "")
})

test("does not set aria-invalid before a submission is attempted", async ({ page }) => {
  await loadBlok(page, FORM)
  await setValue(page, "username", "")

  await expect(page.locator('input[name="username"]')).not.toHaveAttribute("aria-invalid")
})

test("sets aria-invalid after a submission is attempted", async ({ page }) => {
  await loadBlok(page, FORM)
  await page.getByRole("button", { name: "Submit" }).click()
  await setValue(page, "username", "")

  await expect(page.locator('input[name="username"]')).toHaveAttribute("aria-invalid", "true")
})

test("points aria-errormessage at the messages container after a submission is attempted", async ({ page }) => {
  await loadBlok(page, FORM)
  await page.getByRole("button", { name: "Submit" }).click()
  await setValue(page, "username", "")

  const messages = page.locator('blok-cv-messages[input-name="username"]')

  await expect(page.locator('input[name="username"]')).toHaveAttribute("aria-invalid", "true")
  await expect(page.locator('input[name="username"]'))
    .toHaveAttribute("aria-errormessage", await messages.getAttribute("id"))
})

test("dispatches blok:invalid and blok:valid as the field's validity changes", async ({ page }) => {
  await loadBlok(page, FORM)
  await page.evaluate(() => {
    window.events = []
    const blokForm = document.querySelector("blok-form")
    blokForm.addEventListener("blok:invalid", () => window.events.push("invalid"))
    blokForm.addEventListener("blok:valid", () => window.events.push("valid"))
  })

  await setValue(page, "username", "")
  await setValue(page, "username", "pat")

  expect(await page.evaluate(() => window.events)).toEqual(["invalid", "valid"])
})
