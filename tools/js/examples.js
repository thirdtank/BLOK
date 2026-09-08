// Inline documentation examples.
//
// This module is self-contained: it knows how to pull `@example` blocks out of
// CSS comments, expand the `{class}` placeholder, wrap the "lesson" markup in a
// `<blok-docs-rule-preview>` custom element (styled by site/examples.css), and emit the
// preview + code HTML that gets embedded in the docs.
//
// It is deliberately isolated from the rest of docs.js so the example feature
// can evolve (or be removed) without touching the core reference parser.

import { highlight }     from "./highlight.js"

// Strip the comment framing (leading/trailing ` * `) from a single line while
// preserving any indentation that follows it. This mirrors docs.js's
// normalizeComment but is applied per line so fenced example bodies keep their
// internal indentation.
function stripCommentFraming(line) {
  return line.replace(/^\s*\*\s?/, "").replace(/\s*\*\s?$/, "")
}

function parseParams(rest, location) {
  const params = {}

  rest.split(":").map((segment) => segment.trim()).filter(Boolean).forEach((segment) => {
    const eq = segment.indexOf("=")
    if (eq === -1) {
      throw new Error(`${location} has malformed @example param "${segment}" (expected key=value)`)
    }
    params[segment.slice(0, eq)] = segment.slice(eq + 1)
  })

  return params
}

// Pull every `@example` and `@overview` block out of a raw comment, preserving
// the source order of the blocks and the Markdown between them.  Each returned
// segment is either a Markdown run or an example/overview block.
//
// `@example` renders once per rule (with `{class}` expanded to that class).
// `@overview` is declared on a @group/@scale comment and renders once for the
// whole section, repeating its body for every member class.
export function extractOrdered(rawText, location = "") {
  const lines = (rawText ?? "").split("\n").map(stripCommentFraming)
  const segments = []
  let markdown = []
  let i = 0

  const flushMarkdown = () => {
    if (markdown.length > 0) {
      segments.push({ kind: "markdown", text: markdown.join("\n") })
      markdown = []
    }
  }

  while (i < lines.length) {
    const match = lines[i].trim().match(/^@(example|overview)\b(.*)$/)
    if (!match) {
      markdown.push(lines[i])
      i += 1
      continue
    }

    const tag = match[1]
    const params = parseParams(match[2], location)

    // Find the opening fence, skipping any blank lines after the tag.
    let open = i + 1
    while (open < lines.length && lines[open].trim() === "") open += 1

    const fence = lines[open]?.trim().match(/^```(\S*)$/)
    if (!fence) {
      throw new Error(`${location} @${tag} must be followed by a fenced code block`)
    }

    const body = []
    let close = open + 1
    while (close < lines.length && lines[close].trim() !== "```") {
      body.push(lines[close])
      close += 1
    }

    if (close >= lines.length) {
      throw new Error(`${location} @${tag} code block is not closed`)
    }

    const block = {
      layout: params.layout,
      setup: params.setup ?? null,
      height: params.height ?? null,
      group: params.group ?? null,
      theme: params.theme ?? null,
      lang: fence[1] || "html",
      body: body.join("\n").replace(/^\n+|\n+$/g, ""),
    }

    flushMarkdown()
    segments.push({ kind: tag, block })

    i = close + 1
  }

  flushMarkdown()
  return segments
}

// The block/kind split used by the reference parser (which attaches examples to
// rules rather than rendering them in place).  Built from extractOrdered so the
// two stay in sync.
export function extractExamples(rawText, location = "") {
  const segments = extractOrdered(rawText, location)
  const examples = []
  const overviews = []
  const kept = []

  segments.forEach((segment) => {
    if (segment.kind === "example") {
      examples.push(segment.block)
    } else if (segment.kind === "overview") {
      overviews.push(segment.block)
    } else {
      kept.push(segment.text)
    }
  })

  return { examples: examples, overviews: overviews, text: kept.join("\n").trim() }
}

// Wrap example markup in a `<blok-docs-rule-preview>` custom element. The
// `layout` and (optional) `setup` become attributes that site/examples.css targets via
// attribute selectors, so there are no per-layout template files to maintain.
function renderLayout(layout, setup, slot, location) {
  if (!layout) {
    throw new Error(`${location} requires a layout`)
  }

  if (!/^[a-z0-9-]+$/.test(layout)) {
    throw new Error(`${location} has malformed @example layout "${layout}"`)
  }

  return `<blok-docs-rule-preview layout="${layout}"${setupAttr(setup, location)}>${slot}</blok-docs-rule-preview>`
}

// An optional, JS-free light/dark toggle for an overview. The checkbox flips the
// preview's `color-scheme` via `:has()` (see site/examples.css), so `light-dark()`
// tokens re-resolve within the overview only.
function themeToggle(theme, location) {
  if (!theme) return ""

  if (theme !== "toggle") {
    throw new Error(`${location} has unsupported @overview theme "${theme}" (only "toggle" is supported)`)
  }

  return `<label class="theme-toggle"><input type="checkbox"> Dark Mode</label>\n`
}

// Build the space-separated `setup` attribute (targetable with `[setup~="x"]`).
function setupAttr(setup, location) {
  if (!setup) return ""

  const tokens = setup.split(",").map((name) => name.trim()).filter(Boolean)
  tokens.forEach((name) => {
    if (!/^[a-z0-9-]+$/.test(name)) {
      throw new Error(`${location} has malformed @example setup "${name}"`)
    }
  })

  return ` setup="${tokens.join(" ")}"`
}

// Expand the per-class placeholders in a fenced body:
//   {class}       the full class name, e.g. `bg-brand-50`
//   {class-mono}  the class name wrapped in <code>
//   {class-base}  the class name with its last `-segment` removed, e.g. `bg-brand`
//                 (handy as a row label in @overview grids)
function expandPlaceholders(body, className) {
  return body
    .split("{class-mono}").join(`<code>.${className}</code>`)
    .split("{class-base}").join(className.replace(/-[^-]+$/, ""))
    .split("{class}").join(className)
}

// Build one example, expanding `{class}` with the rule's class. Returns the
// rendered preview and the highlighted source as separate HTML strings so the
// template can arrange them.
function buildExample(example, className, location) {
  const lesson = expandPlaceholders(example.body, className).trim()
  const layout = renderLayout(example.layout, example.setup, lesson, location)
  const heightAttr = example.height ? ` height="${example.height}"` : ""
  const code = highlight(lesson, example.lang)

  return {
    previewHtml: `<blok-docs-rule-preview-container${heightAttr}>\n${layout}\n</blok-docs-rule-preview-container>`,
    codeHtml: `<pre><code class="language-${example.lang}">${code}</code></pre>`,
  }
}

// Build every example for one rule, expanding `{class}` with the rule's class.
export function buildExamples(examples, className, location = "") {
  return examples.map((example) => buildExample(example, className, location))
}

// Prepare a component example for rendering: its literal markup plus highlighted
// source.  The surrounding HTML lives in `component-example.ejs`, so this stays
// markup-free like the rest of the docs generation.
export function buildComponentExample(example) {
  const lesson = example.body.trim()

  return {
    lesson: lesson,
    lang: example.lang,
    codeHtml: highlight(lesson, example.lang),
  }
}

// Group class names into runs that share the same base (everything before the
// last `-segment`), preserving order. `brand-50 … brand-950, gray-50 …` becomes
// one run per colour family.
function groupByBase(classNames) {
  const groups = []

  classNames.forEach((className) => {
    const base = className.replace(/-[^-]+$/, "")
    const last = groups[groups.length - 1]
    if (last && last.base === base) {
      last.items.push(className)
    } else {
      groups.push({ base: base, items: [className] })
    }
  })

  return groups
}

// Build one compact overview for a whole @group/@scale: the body is a row
// template that is repeated once per member class, then wrapped in the layout.
// With `group=base`, members that share a base are wrapped in a labelled row so
// the base name appears as real text once per row (not once per member).
// Only the (single) template is shown as source, since repeating every row would
// be noise.
function buildOverview(overview, classNames, location) {
  if (overview.group && overview.group !== "base") {
    throw new Error(`${location} has unsupported @overview group "${overview.group}" (only "base" is supported)`)
  }

  const expand = (className) => expandPlaceholders(overview.body, className).trim()

  // The "step" is the last `-segment` of a class name (e.g. blue-300 -> 300).
  const stepOf = (className) => className.slice(className.lastIndexOf("-") + 1)

  let rows
  if (overview.group === "base") {
    const groups = groupByBase(classNames)
    // A single header row labels the columns with their step, so a reader can
    // cross the row label (base) with a column (step) to form the full class.
    const head = groups.length
      ? `<div class="overview-row overview-head">` +
        `<span class="overview-row-label"></span>` +
        `<div class="overview-row-headers">${groups[0].items.map((className) => `<span>-${stepOf(className)}</span>`).join("")}</div>` +
        `</div>`
      : ""
    const body = groups.map((group) =>
      `<div class="overview-row">` +
      `<span class="overview-row-label">${group.base}</span>` +
      `<div class="overview-row-items">${group.items.map(expand).join("\n")}</div>` +
      `</div>`
    ).join("\n")
    rows = `${head}\n${body}`
  } else {
    rows = classNames.map(expand).join("\n")
  }
  const control = themeToggle(overview.theme, location)
  const layout = renderLayout(overview.layout, overview.setup, control + rows, location)
  const code = highlight(overview.body, overview.lang)

  return {
    previewHtml: `<blok-docs-rule-preview-container overview>\n${layout}\n</blok-docs-rule-preview-container>`,
    codeHtml: `<pre><code class="language-${overview.lang}">${code}</code></pre>`,
  }
}

// Build every overview for one @group/@scale, repeating each across `classNames`.
export function buildOverviews(overviews, classNames, location = "") {
  return overviews.map((overview) => buildOverview(overview, classNames, location))
}
