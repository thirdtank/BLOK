import { test, expect } from "@playwright/test"
import { loadBlok } from "../helpers/blok-page.js"

// Playwright does not round-trip Set across the page boundary, so the Set is
// built here rather than inside page.evaluate.
const keys = async (page) => new Set(await page.evaluate(() =>
  [...document.querySelectorAll('[data-testid="messages"] blok-cv')].map((element) => element.getAttribute("key"))
))

test("assigns a generated id when connected", async ({ page }) => {
  await loadBlok(page, `
    <blok-cv-messages></blok-cv-messages>
    <blok-cv-messages></blok-cv-messages>
  `)

  const ids = await page.evaluate(() =>
    [...document.querySelectorAll("blok-cv-messages")].map((element) => element.id)
  )

  expect(ids[0]).toMatch(/^error-\S+$/)
  expect(ids[1]).toMatch(/^error-\S+$/)
  expect(ids[0]).not.toEqual(ids[1])
})

test("keeps an id that is already set", async ({ page }) => {
  await loadBlok(page, `
    <blok-cv-messages id="my-errors"></blok-cv-messages>
  `)

  await expect(page.locator("blok-cv-messages")).toHaveAttribute("id", "my-errors")
})

test("creates a message for each failing ValidityState attribute", async ({ page }) => {
  await loadBlok(page, `
    <blok-cv-messages data-testid="messages"></blok-cv-messages>
  `)
  await page.evaluate(() => {
    document.querySelector('[data-testid="messages"]').createMessages({
      validityState: { valueMissing: true, tooShort: true, typeMismatch: false },
      inputName: "title",
    })
  })

  const messages = page.locator('[data-testid="messages"] blok-cv')

  await expect(messages).toHaveCount(2)
  expect(await keys(page)).toEqual(new Set(["cv.cs.tooShort", "cv.cs.valueMissing"]))
  await expect(messages.first()).toHaveAttribute("input-name", "title")
  await expect(messages.first()).toHaveAttribute("client-side", "")
})

test("ignores customError", async ({ page }) => {
  await loadBlok(page, `
    <blok-cv-messages data-testid="messages"></blok-cv-messages>
  `)
  await page.evaluate(() => {
    document.querySelector('[data-testid="messages"]').createMessages({
      validityState: { customError: true },
      inputName: "title",
    })
  })

  await expect(page.locator('[data-testid="messages"] blok-cv')).toHaveCount(0)
})

test("replaces client-side messages on subsequent calls", async ({ page }) => {
  await loadBlok(page, `
    <blok-cv-messages data-testid="messages"></blok-cv-messages>
  `)
  await page.evaluate(() => {
    const messages = document.querySelector('[data-testid="messages"]')
    messages.createMessages({ validityState: { valueMissing: true }, inputName: "title" })
    messages.createMessages({ validityState: { tooShort: true }, inputName: "title" })
  })

  expect(await keys(page)).toEqual(new Set(["cv.cs.tooShort"]))
})

test("keeps server-side messages when creating client-side messages", async ({ page }) => {
  await loadBlok(page, `
    <blok-cv-messages data-testid="messages">
      <blok-cv key="cv.cs.required" input-name="title" server-side></blok-cv>
    </blok-cv-messages>
  `)
  await page.evaluate(() => {
    document.querySelector('[data-testid="messages"]').createMessages({
      validityState: { valueMissing: true },
      inputName: "title",
    })
  })

  expect(await keys(page)).toEqual(new Set(["cv.cs.required", "cv.cs.valueMissing"]))
})

test("forwards show-warnings to created messages", async ({ page }) => {
  await loadBlok(page, `
    <blok-cv-messages data-testid="messages" show-warnings="cv-test"></blok-cv-messages>
  `)
  await page.evaluate(() => {
    document.querySelector('[data-testid="messages"]').createMessages({
      validityState: { valueMissing: true },
      inputName: "title",
    })
  })

  await expect(page.locator('[data-testid="messages"] blok-cv')).toHaveAttribute("show-warnings", "cv-test")
})

test("clearClientSideMessages removes only client-side messages", async ({ page }) => {
  await loadBlok(page, `
    <blok-cv-messages data-testid="messages">
      <blok-cv key="cv.cs.client" input-name="title" client-side></blok-cv>
      <blok-cv key="cv.cs.server" input-name="title" server-side></blok-cv>
    </blok-cv-messages>
  `)
  await page.evaluate(() => {
    document.querySelector('[data-testid="messages"]').clearClientSideMessages()
  })

  expect(await keys(page)).toEqual(new Set(["cv.cs.server"]))
})

test("clearServerSideMessages removes only server-side messages", async ({ page }) => {
  await loadBlok(page, `
    <blok-cv-messages data-testid="messages">
      <blok-cv key="cv.cs.client" input-name="title" client-side></blok-cv>
      <blok-cv key="cv.cs.server" input-name="title" server-side></blok-cv>
    </blok-cv-messages>
  `)
  await page.evaluate(() => {
    document.querySelector('[data-testid="messages"]').clearServerSideMessages()
  })

  expect(await keys(page)).toEqual(new Set(["cv.cs.client"]))
})
