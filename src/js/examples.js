// Inline documentation examples.
//
// This module is self-contained: it knows how to pull `@example` blocks out of
// CSS comments, expand the `{class}` placeholder, wrap the "lesson" markup in a
// named layout, and emit the preview + code HTML that gets embedded in the docs.
//
// It is deliberately isolated from the rest of docs.js so the example feature
// can evolve (or be removed) without touching the core reference parser.

import fs                from "fs"
import path              from "path"
import { fileURLToPath } from "url"
import { highlight }     from "./highlight.js"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const layoutsDir = path.join(__dirname, "examples/layouts")
const layoutCache = new Map()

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

// Pull every `@example` and `@overview` block out of a raw comment. Returns the
// parsed blocks (split by kind) plus the comment text with those blocks removed
// (so the normal doc/@-rule parser never sees them).
//
// `@example` renders once per rule (with `{class}` expanded to that class).
// `@overview` is declared on a @group/@scale comment and renders once for the
// whole section, repeating its body for every member class.
export function extractExamples(rawText, location = "") {
  const lines = (rawText ?? "").split("\n").map(stripCommentFraming)
  const examples = []
  const overviews = []
  const kept = []
  let i = 0

  while (i < lines.length) {
    const match = lines[i].trim().match(/^@(example|overview)\b(.*)$/)
    if (!match) {
      kept.push(lines[i])
      i += 1
      continue
    }

    const tag = match[1]
    const params = parseParams(match[2], location)
    if (!params.layout) {
      throw new Error(`${location} @${tag} requires a layout, e.g. @${tag}:layout=box`)
    }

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
      lang: fence[1] || "html",
      body: body.join("\n").replace(/^\n+|\n+$/g, ""),
    }

    ;(tag === "overview" ? overviews : examples).push(block)

    i = close + 1
  }

  return { examples: examples, overviews: overviews, text: kept.join("\n").trim() }
}

function loadLayout(name, location) {
  if (layoutCache.has(name)) return layoutCache.get(name)

  const file = path.join(layoutsDir, `${name}.html`)
  if (!fs.existsSync(file)) {
    throw new Error(`${location} references unknown example layout "${name}"`)
  }

  const template = fs.readFileSync(file, "utf8").trim()
  layoutCache.set(name, template)
  return template
}

function setupClass(setup, location) {
  if (!setup) return ""

  return setup.split(",").map((name) => name.trim()).filter(Boolean).map((name) => {
    if (!/^[a-z0-9-]+$/.test(name)) {
      throw new Error(`${location} has malformed @example setup "${name}"`)
    }
    return ` example--${name}`
  }).join("")
}

// Expand the per-class placeholders in a fenced body:
//   {class}       the full class name, e.g. `bg-brand-50`
//   {class-mono}  the class name wrapped in <code>
//   {class-base}  the class name with its last `-segment` removed, e.g. `bg-brand`
//                 (handy as a row label in @overview grids)
function expandPlaceholders(body, className) {
  return body.
           split("{class-mono}").
           join(`<code>${className}</code>`).
           split("{class-base}").
           join(className.replace(/-[^-]+$/, "")).
           split("{class}").
           join(className)
}

// Build one example, expanding `{class}` with the rule's class. Returns the
// rendered preview and the highlighted source as separate HTML strings so the
// template can arrange them.
function buildExample(example, className, location) {
  const lesson = expandPlaceholders(example.body, className).trim()
  const template = loadLayout(example.layout, location)
  if (example.setup && !template.includes("{{setupClass}}")) {
    throw new Error(`${location} uses setup on example layout "${example.layout}", but that layout does not accept setup`)
  }
  const layout = template
    .split("{{slot}}").join(lesson)
    .split("{{setupClass}}").join(setupClass(example.setup, location))
  const heightAttr = example.height ? ` data-example-height="${example.height}"` : ""
  const code = highlight(lesson, example.lang)

  return {
    previewHtml: `<div class="preview"${heightAttr}>\n${layout}\n</div>`,
    codeHtml: `<pre><code class="language-${example.lang}">${code}</code></pre>`,
  }
}

// Build every example for one rule, expanding `{class}` with the rule's class.
export function buildExamples(examples, className, location = "") {
  return examples.map((example) => buildExample(example, className, location))
}

// Group class names into runs that share the same base (everything before the
// last `-segment`), preserving order. `brand-50 … brand-950, gray-50 …` becomes
// one run per colour family.
function groupByBase(classNames) {
  const groups = []

  classNames.forEach((className) => {
    const base = className.replace(/-[^-]+$/, "")
    const last = groups[groups.length - 1]
    if (last && last.base === base) last.items.push(className)
    else groups.push({ base: base, items: [className] })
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
        `<div class="overview-row-items">${groups[0].items.map((className) => `<span>${stepOf(className)}</span>`).join("")}</div>` +
        `</div>`
      : ""
    const body = groups.map((group) =>
      `<div class="overview-row">` +
      `<span class="overview-row-label">${group.base}</span>` +
      `<div class="overview-row-items">${group.items.map(expand).join("\n")}</div>` +
      `</div>`
    ).join("\n")
    rows = `${head}\n${body}`
  }
  else {
    rows = classNames.map(expand).join("\n")
  }
  const template = loadLayout(overview.layout, location)
  if (overview.setup && !template.includes("{{setupClass}}")) {
    throw new Error(`${location} uses setup on overview layout "${overview.layout}", but that layout does not accept setup`)
  }
  const layout = template.
                   split("{{slot}}").join(rows).
                   split("{{setupClass}}").join(setupClass(overview.setup, location))
  const code = highlight(overview.body, overview.lang)

  return {
    previewHtml: `<div class="preview preview-overview">\n${layout}\n</div>`,
    codeHtml: `<pre><code class="language-${overview.lang}">${code}</code></pre>`,
  }
}

// Build every overview for one @group/@scale, repeating each across `classNames`.
export function buildOverviews(overviews, classNames, location = "") {
  return overviews.map((overview) => buildOverview(overview, classNames, location))
}
