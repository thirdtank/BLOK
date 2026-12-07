import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

const translation = (key, value) => `
  <blok-i18n-translation key="${key}" value="${value}"></blok-i18n-translation>
`

test("i18nKey builds a key under the cv namespace", async ({ page }) => {
  await loadBlok(page)

  expect(await page.evaluate(() => BLOK.ConstraintViolationMessage.i18nKey())).toBe("cv")
  expect(await page.evaluate(() => BLOK.ConstraintViolationMessage.i18nKey("cs", "fieldNames", "title"))).toBe("cv.cs.fieldNames.title")
})

test("createElement sets the attributes it documents", async ({ page }) => {
  await loadBlok(page)
  await page.evaluate(() => {
    const { ConstraintViolationMessage } = window.BLOK
    document.body.append(ConstraintViolationMessage.createElement(document, {
      key: "required",
      "input-name": "title",
      "show-warnings": "cv-test",
    }))
  })

  const message = page.locator("blok-cv")

  await expect(message).toHaveAttribute("key", "cv.cs.required")
  await expect(message).toHaveAttribute("input-name", "title")
  await expect(message).toHaveAttribute("client-side", "")
  await expect(message).toHaveAttribute("show-warnings", "cv-test")
  await expect(message).not.toHaveAttribute("server-side")
})

test("createElement without optional attributes does not set them", async ({ page }) => {
  await loadBlok(page)
  await page.evaluate(() => {
    const { ConstraintViolationMessage } = window.BLOK
    document.body.append(ConstraintViolationMessage.createElement(document, { key: "required" }))
  })

  await expect(page.locator("blok-cv")).not.toHaveAttribute("input-name")
  await expect(page.locator("blok-cv")).not.toHaveAttribute("show-warnings")
})

test("markServerSide only marks blok-cv elements", async ({ page }) => {
  await loadBlok(page)
  await page.evaluate(() => {
    const { ConstraintViolationMessage } = window.BLOK
    const message = ConstraintViolationMessage.createElement(document, { key: "required", "input-name": "title" })
    const other = document.createElement("div")
    ConstraintViolationMessage.markServerSide(message)
    ConstraintViolationMessage.markServerSide(other)
    document.body.append(message, other)
  })

  await expect(page.locator("blok-cv")).toHaveAttribute("server-side", "true")
  await expect(page.locator("div")).not.toHaveAttribute("server-side")
})

test("the selectors separate client-side from server-side messages", async ({ page }) => {
  await loadBlok(page)

  const counts = await page.evaluate(() => {
    const { ConstraintViolationMessage } = window.BLOK
    const clientSide = ConstraintViolationMessage.createElement(document, { key: "required", "input-name": "title" })
    const serverSide = ConstraintViolationMessage.createElement(document, { key: "required", "input-name": "title" })
    ConstraintViolationMessage.markServerSide(serverSide)
    document.body.append(clientSide, serverSide)

    return {
      clientSide: document.querySelectorAll(ConstraintViolationMessage.clientSideSelector()).length,
      serverSide: document.querySelectorAll(ConstraintViolationMessage.serverSideSelector()).length,
    }
  })

  expect(counts).toEqual({ clientSide: 1, serverSide: 1 })
})

test("renders the message using the field's localized name", async ({ page }) => {
  await loadBlok(page, `
    ${translation("cv.cs.fieldNames.title", "Title")}
    ${translation("cv.cs.required", "%{field} is required")}
  `)
  await page.evaluate(() => {
    const { ConstraintViolationMessage } = window.BLOK
    document.body.append(ConstraintViolationMessage.createElement(document, { key: "required", "input-name": "title" }))
  })

  await expect(page.locator("blok-cv")).toHaveText("Title is required")
})

test("falls back to the 'this field' translation when the field has no name", async ({ page }) => {
  await loadBlok(page, `
    ${translation("cv.this_field", "This field")}
    ${translation("cv.cs.required", "%{field} is required")}
  `)
  await page.evaluate(() => {
    const { ConstraintViolationMessage } = window.BLOK
    document.body.append(ConstraintViolationMessage.createElement(document, { key: "required", "input-name": "unknown" }))
  })

  await expect(page.locator("blok-cv")).toHaveText("This field is required")
})

test("falls back to the literal 'this field' when no field name translates", async ({ page }) => {
  await loadBlok(page, `
    ${translation("cv.cs.required", "Please fix %{field}")}
  `)
  await page.evaluate(() => {
    const { ConstraintViolationMessage } = window.BLOK
    document.body.append(ConstraintViolationMessage.createElement(document, { key: "required", "input-name": "unknown" }))
  })

  await expect(page.locator("blok-cv")).toHaveText("Please fix this field")
})

test("renders nothing when the message translation is missing", async ({ page }) => {
  await loadBlok(page)
  await page.evaluate(() => {
    const { ConstraintViolationMessage } = window.BLOK
    document.body.append(ConstraintViolationMessage.createElement(document, { key: "required", "input-name": "title" }))
  })

  await expect(page.locator("blok-cv")).toHaveText("")
})

test("that I18nTranslation is defined before this element, otherwise things don't work", async ({ page }) => {
  const errors = []
  page.on("pageerror", (error) => errors.push(error.message))

  await loadBlok(page, `
    ${translation("cv.cs.fieldNames.title", "Title")}
    ${translation("cv.cs.required", "%{field} is required")}
    <blok-cv key="cv.cs.required" input-name="title" server-side></blok-cv>
  `)

  await expect(page.locator("blok-cv")).toHaveText("Title is required")
  expect(errors).toEqual([])
})
