import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import { Marked } from "marked"
import postcss from "postcss"
import ejs from "ejs"
import esbuild from "esbuild"
import { highlight, esc } from "./highlight.js"
import { extractExamples, extractOrdered, buildExamples, buildComponentExample, buildOverviews } from "./examples.js"
import { getJsPages, buildJsReferences, buildJsNav, renderJsPage, renderJsOverview } from "./js-docs.js"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const siteDir     = path.join(__dirname, "../../site")
const ejsDir      = path.join(__dirname, "../ejs")
const cssPath     = path.join(__dirname, "../../dist/blok.css")
const jsPath      = path.join(__dirname, "../../dist/blok.js")
const propsDir    = path.join(__dirname, "../../src/css/base/properties")
const cssDir      = path.join(__dirname, "../../src/css")
const jsSrcDir    = path.join(__dirname, "../../src/js")
const outputDir   = path.join(__dirname, "../../docs")
const siteJsPath  = path.join(siteDir, "index.js")
const siteJsOutputPath = path.join(outputDir, "index.js")
const recipesDir  = path.join(siteDir, "recipes")
const recipesIndexPath = path.join(recipesDir, "index.md")
const jsOverviewPath = path.join(siteDir, "js/index.md")
const layoutPath  = path.join(ejsDir, "layout.ejs")
const docsTplPath = path.join(ejsDir, "docs.ejs")
const referenceTplPath = path.join(ejsDir, "reference.ejs")
const propertiesTplPath = path.join(ejsDir, "properties.ejs")
const componentTplPath = path.join(ejsDir, "component.ejs")
const componentExampleTplPath = path.join(ejsDir, "component-example.ejs")
const referenceOverviewTplPath = path.join(ejsDir, "reference-overview.ejs")

// Top-level site navigation, loaded from site/nav.json. Each entry points at a
// section's landing page; pages within that path use the docs template and
// share the section's sidebar nav.
let topNav = { sections: [] }

// Absolute hrefs for the stylesheets and script every page references.
const blokCssHref   = "/blok.css"
const siteJsHref    = "/index.js"
const stylesCssHref = "/styles.css"

// Color-family token prefixes used to recognize color custom properties.
const COLOR_FAMILIES = [
  "brand", "gray", "red", "orange", "amber", "yellow", "lime",
  "green", "teal", "cyan", "blue", "indigo", "purple", "pink",
]


// Recursively collect every file under a directory, returning absolute paths.
function collectFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })

  return entries.reduce((files, entry) => {
    const fullPath = path.join(dir, entry.name)

    if (entry.name === ".DS_Store") {
      return files
    }

    if (entry.isDirectory()) {
      return files.concat(collectFiles(fullPath))
    }

    return files.concat(fullPath)
  }, [])
}

// Turn heading text into a URL-friendly id.
function slugify(text) {
  return text
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{N}]+/gu, "-")
    .replace(/^-+|-+$/g, "")
}

// Read the @import order declared in a directory's index.css, returning the
// imported file names (basenames) in source order. Returns [] when the file is
// missing or has no @import rules.
function importOrder(directoryPath) {
  const indexPath = path.join(directoryPath, "index.css")
  if (!fs.existsSync(indexPath)) return []

  let ast
  try {
    ast = postcss.parse(fs.readFileSync(indexPath, "utf8"), { from: indexPath })
  } catch {
    return []
  }

  const order = []
  ast.nodes?.forEach((node) => {
    if (node.type === "atrule" && node.name === "import") {
      const match = node.params?.match(/["']([^"']+)["']/)
      if (match) {
        order.push(path.basename(match[1]))
      }
    }
  })

  return order
}

// Compare two items by the position of a name in an import-order list. Names
// missing from the list sort after all listed names, alphabetically among
// themselves.
function importOrderComparator(order, nameOf) {
  const position = (name) => {
    const index = order.indexOf(name)
    return index === -1 ? order.length : index
  }

  return (a, b) => {
    const aName = nameOf(a)
    const bName = nameOf(b)
    const aIndex = position(aName)
    const bIndex = position(bName)
    if (aIndex !== bIndex) return aIndex - bIndex
    return aName.localeCompare(bName)
  }
}

// Which @-rules each comment kind may use, and their allowed values.  A value
// of `true` means the @-rule accepts any value that matches the rule grammar
// (lowercase letters, digits, and dashes).
const allowedDocRules = {
  file: {
    visibility: ["private"],
    "property-group": true,
  },
  block: {
    visibility: ["private"],
    "property-group": true,
  },
  property: {
    customization: ["recommended", "ok", "discouraged"],
    visibility: ["private"],
  },
}

function nodeLocation(node, filePath) {
  if (!node?.source?.start) return filePath

  return `${filePath}:${node.source.start.line}:${node.source.start.column}`
}

function docsError(message, node, filePath) {
  throw new Error(`${nodeLocation(node, filePath)} ${message}`)
}

function normalizeComment(text) {
  if (!text) return ""

  return text
    .split("\n")
    .map((line) => line.replace(/^\s*\*\s?/, "").replace(/\s*\*\s?$/, ""))
    .join("\n")
    .trim()
}

function parseDocRules(text, kind, node, filePath) {
  // Inline {@see:...} references are prose, not directives; remove them before
  // tokenizing so they don't get mistaken for malformed @-rules.
  const normalized = normalizeComment(text).replace(/\{@see:[^}]+\}/g, "")
  const allowed = allowedDocRules[kind]
  const rules = {}
  const ruleMatches = normalized.matchAll(/@\S+/g)

  for (const match of ruleMatches) {
    const token = match[0]
    const rule = token.match(/^@([a-z0-9-]+):([a-z0-9-]+)$/)

    if (!rule) {
      docsError(`has invalid documentation rule "${token}"`, node, filePath)
    }

    const [, key, value] = rule
    if (!allowed[key]) {
      docsError(`uses @${key}, which is not allowed on ${kind} comments`, node, filePath)
    }

    if (allowed[key] !== true && !allowed[key].includes(value)) {
      docsError(`uses unsupported @${key}:${value}`, node, filePath)
    }

    if (rules[key] != null) {
      docsError(`defines @${key} more than once`, node, filePath)
    }

    rules[key] = value
  }

  return rules
}

function cleanDoc(text) {
  return normalizeComment(text)
    // Strip standalone @-rule directives, but leave inline {@see:...} links alone.
    .replace(/(?<!\{)@([a-z0-9-]+):([a-z0-9-]+)\s*/g, "")
    .trim()
}

function formatDeclaration(node) {
  const definition = node.toString().trim()
  return definition.endsWith(";") ? definition : `${definition};`
}

// Heuristic: does this custom-property value represent a color? We only need to
// know whether to render a swatch; the browser resolves the actual value at
// runtime (including relative-color oklch(from ...) definitions).
function isColorValue(value) {
  if (!value) return false
  const v = value.trim().toLowerCase()
  const families = COLOR_FAMILIES.join("|")
  return (
    // A color function: oklch(), color-mix(), rgb(), hsl(), etc.
    /^(oklch|oklab|lch|lab|color|color-mix|rgba?|hsla?|hwb)\(/.test(v) ||
    // A hex literal.
    /^#[0-9a-f]{3,8}$/.test(v) ||
    // A value that is solely a reference to another color-family custom property
    // (e.g. var(--brand-base), var(--red-500)).
    new RegExp(`^var\\(--(${families})(-[a-z0-9-]+)?\\)$`).test(v)
  )
}

// Read a file's first "real" comment (one whose text is non-empty after the
// given transform), applying `transform` to that comment's text. Returns "" when
// the file has no such comment. `cleanDoc` strips @-rule directives, while
// `normalizeComment` keeps everything (including inline {@see:...} references).
function readLeadingComment(filePath, transform) {
  if (!fs.existsSync(filePath)) return ""

  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })
  const firstNode = ast.nodes.find((node) => node.type !== "comment" || transform(node.text) !== "")

  return firstNode?.type === "comment" ? transform(firstNode.text) : ""
}

// Like readLeadingComment, but return the first non-empty leading comment node
// (or null) instead of its transformed text.
function readLeadingCommentNode(filePath) {
  if (!fs.existsSync(filePath)) return null

  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })
  const firstNode = ast.nodes.find((node) => node.type !== "comment" || cleanDoc(node.text) !== "")

  return firstNode?.type === "comment" ? firstNode : null
}

// Collect every custom-property declaration in a list of PostCSS nodes,
// regardless of the containing rule.  Comments applying to a declaration are
// those immediately preceding it within the same block; a comment sitting just
// before a nested rule is treated as a section comment and not propagated into
// that rule's children.
function collectProperties(nodes, filePath) {
  const properties = []

  const visit = (list) => {
    let pendingComment = null

    list.forEach((node) => {
      if (node.type === "comment") {
        pendingComment = node
        return
      }

      if (node.type === "decl" && node.prop.startsWith("--")) {
        const propertyRules = parseDocRules(pendingComment?.text ?? "", "property", pendingComment, filePath)

        properties.push({
          name: node.prop,
          doc: cleanDoc(pendingComment?.text ?? ""),
          definition: formatDeclaration(node),
          customization: propertyRules.customization ?? null,
          visibility: propertyRules.visibility ?? null,
          isColor: isColorValue(node.value),
        })

        pendingComment = null
        return
      }

      if ((node.type === "rule" || node.type === "atrule") && Array.isArray(node.nodes)) {
        // Drop any comment that preceded this rule and descend into its children.
        visit(node.nodes)
        pendingComment = null
        return
      }

      pendingComment = null
    })
  }

  visit(nodes)
  return properties
}

function parsePropertiesFile(filePath) {
  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })

  const fileComment = ast.nodes.find((node) => node.type === "comment" && cleanDoc(node.text) !== "") ?? null
  const fileRules = parseDocRules(fileComment?.text ?? "", "file", fileComment, filePath)

  return {
    fileDoc: cleanDoc(fileComment?.text ?? ""),
    visibility: fileRules.visibility ?? null,
    groupName: fileRules["property-group"] ?? null,
    properties: collectProperties(ast.nodes, filePath),
  }
}

// Return the @property-group name declared in a file's leading doc comment, or
// null when the file does not declare one.
function declaredPropertyGroupName(filePath) {
  const comment = readLeadingCommentNode(filePath)
  if (!comment) return null
  const match = normalizeComment(comment.text).match(/@property-group:([a-z0-9-]+)/)
  return match ? match[1] : null
}

// Collect "embedded" custom-property sections from a component file: a comment
// carrying @property-group that immediately precedes a rule (a :root or @scope
// block) holding custom-property declarations.  Unlike files whose *leading*
// comment declares @property-group (which become standalone pages), these
// render at the bottom of the component's own reference page.
function collectPropertySections(filePath) {
  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })
  const sections = []

  ast.nodes.forEach((node, index) => {
    if (node.type !== "comment") return

    if (!/^@property-group:[a-z0-9-]+\s*$/m.test(normalizeComment(node.text))) return

    const rules = parseDocRules(node.text, "block", node, filePath)
    if (!rules["property-group"]) return

    const next = ast.nodes[index + 1]
    if (!next || (next.type !== "rule" && next.type !== "atrule")) {
      docsError("must be followed by a rule containing custom properties", node, filePath)
    }

    sections.push({
      groupName: rules["property-group"],
      visibility: rules.visibility ?? null,
      doc: cleanDoc(node.text),
      properties: collectProperties(next.nodes ?? [], filePath),
    })
  })

  return sections
}

function getPropertiesData(propertiesDir) {
  const entries = fs.readdirSync(propertiesDir, { withFileTypes: true })
  const pages = []

  entries.forEach((entry) => {
    if (entry.name === "index.css") return

    const fullPath = path.join(propertiesDir, entry.name)
    if (entry.isDirectory()) {
      const dirFiles = fs.readdirSync(fullPath).filter((f) => f !== "index.css" && f.endsWith(".css"))
      const subsections = dirFiles
        .map((f) => ({
          fileName: f,
          data: parsePropertiesFile(path.join(fullPath, f)),
        }))
        .filter((s) => s.data !== null)

      pages.push({
        id: entry.name,
        title: entry.name.charAt(0).toUpperCase() + entry.name.slice(1),
        pageDoc: readLeadingComment(path.join(fullPath, "index.css"), cleanDoc),
        subsections: subsections,
        sourcePath: fullPath,
      })
    } else if (entry.name.endsWith(".css")) {
      const data = parsePropertiesFile(fullPath)
      if (data) {
        const id = path.basename(entry.name, ".css")
        pages.push({
          id: id,
          title: id.charAt(0).toUpperCase() + id.slice(1),
          pageDoc: "",
          subsections: [{ fileName: entry.name, data }],
          sourcePath: fullPath,
        })
      }
    }
  })

  return pages
}

// Discover property-group files outside base/properties/ (currently just
// src/css/components/.css files that declare @property-group).  Files sharing a
// group name become subsections of one page.  Pages and subsections follow the
// @import order declared in the directory's index.css.
function getComponentPropertyPages(componentsDir) {
  if (!fs.existsSync(componentsDir)) return []

  const groups = new Map()

  fs.readdirSync(componentsDir, { withFileTypes: true }).forEach((entry) => {
    if (!entry.isFile() || !entry.name.endsWith(".css") || entry.name === "index.css") return

    const fullPath = path.join(componentsDir, entry.name)
    const groupName = declaredPropertyGroupName(fullPath)
    if (!groupName) return

    const data = parsePropertiesFile(fullPath)
    if (!groups.has(groupName)) groups.set(groupName, [])
    groups.get(groupName).push({ fileName: entry.name, data })
  })

  const order = importOrder(componentsDir)
  const pages = []

  groups.forEach((subsections, groupName) => {
    pages.push({
      id: groupName,
      title: humanize(groupName),
      pageDoc: "",
      subsections: subsections,
      sourcePath: componentsDir,
    })
  })

  pages.sort(importOrderComparator(order, (page) => page.subsections[0]?.fileName ?? ""))
  pages.forEach((page) => {
    page.subsections.sort(importOrderComparator(order, (sub) => sub.fileName))
  })

  return pages
}

// Remove private properties from property pages. A property is private when it
// declares @visibility:private, or inherits it from a file-level
// @visibility:private. Private properties are omitted entirely (rather than
// hidden behind a <details>); subsections left with no visible properties are
// dropped.
function stripPrivateProperties(pages) {
  pages.forEach((page) => {
    page.subsections = page.subsections
      .map((sub) => {
        if (!sub.data) return null

        const filePrivate = sub.data.visibility === "private"
        const properties = (sub.data.properties ?? []).filter(
          (prop) => prop.visibility !== "private" && !filePrivate,
        )

        if (properties.length === 0) return null

        return { ...sub, data: { ...sub.data, properties } }
      })
      .filter(Boolean)
  })
}

function capitalize(word) {
  return word.slice(0,1).toUpperCase() + word.slice(1)
}

// Compute the stable heading ids for a properties page: the page title, then
// each subsection title, then each property heading.  This runs the exact same
// dedupe sequence used when rendering, so cross-reference anchors and rendered
// ids always agree.
function computePropertyPageHeadings(pageData) {
  const headingSeen = {}
  const multiple = pageData.subsections.length > 1
  const pageId = uniqueHeadingId(pageData.title, headingSeen)

  const sections = pageData.subsections.map((sub) => {
    const name = path.basename(sub.fileName, ".css")
    const sectionTitle = humanize(name)
    const titleId = multiple ? uniqueHeadingId(sectionTitle, headingSeen) : null
    const propertyIds = (sub.data?.properties ?? []).map((prop) => uniqueHeadingId(prop.name, headingSeen))

    return { name, sectionTitle, titleId, propertyIds }
  })

  return { pageId, sections }
}

// Build a properties page as HTML via properties.ejs, plus its TOC. Doc-comment
// prose stays Markdown; headings and CSS definitions are structural HTML.
function renderPropertiesPage(pageData, references) {
  const headings = computePropertyPageHeadings(pageData)
  const multiple = pageData.subsections.length > 1

  const model = {
    id: headings.pageId,
    title: pageData.title,
    pageDocHtml: renderMarkdownFragment(resolveInlineSee(pageData.pageDoc, references, null, pageData.sourcePath)),
    subsections: [],
  }

  pageData.subsections.forEach((sub, index) => {
    const { data } = sub
    if (!data) return

    const section = headings.sections[index]

    model.subsections.push({
      showTitle: multiple,
      titleId: section.titleId,
      title: section.sectionTitle,
      fileDocHtml: renderMarkdownFragment(resolveInlineSee(data.fileDoc, references, null, pageData.sourcePath)),
      properties: data.properties.map((prop, propIndex) => ({
        id: section.propertyIds[propIndex],
        name: prop.name,
        customization: prop.customization,
        isColor: prop.isColor,
        docHtml: renderMarkdownFragment(resolveInlineSee(prop.doc, references, null, pageData.sourcePath)),
        cssHtml: `<pre><code class="language-css">${highlight(prop.definition, "css")}</code></pre>`,
      })),
    })
  })

  const html = ejs.render(fs.readFileSync(propertiesTplPath, "utf8"), model, { filename: propertiesTplPath })
  const toc = model.subsections
    .filter((sub) => sub.showTitle)
    .map((sub) => ({ text: sub.title, id: sub.titleId }))

  return { html: html, toc: toc }
}

function humanize(value) {
  return value
    .replace(/^_+|_+$/g, "")
    .split("-")
    .filter(Boolean)
    .map((word) => capitalize(word))
    .join(" ")
}

function parseReferenceRule(line, node, filePath) {
  const rule = line.trim()
  const keyMatch = rule.match(/^@([a-z0-9-]+):/)

  if (!keyMatch) {
    docsError(`has invalid documentation rule "${rule}"`, node, filePath)
  }

  const key = keyMatch[1]
  if (!["category", "group", "scale", "see"].includes(key)) {
    docsError(`uses unsupported documentation rule @${key}`, node, filePath)
  }

  const rest = rule.slice(key.length + 2)

  if (["category", "group", "scale"].includes(key)) {
    const match = rest.match(/^([a-z0-9-]+)(?::(.*))?$/)
    if (!match) {
      docsError(`has invalid @${key} rule "${rule}"`, node, filePath)
    }

    const [, name, title] = match
    return {
      key: key,
      name: name,
      title: title?.trim() || humanize(name),
    }
  }

  const seeMatch = rest.match(/^([^:]+):(.+)$/)
  if (!seeMatch) {
    docsError(`has invalid @see rule "${rule}"`, node, filePath)
  }

  const [, ref, subref] = seeMatch
  if (["category", "group", "scale"].includes(ref) && !subref.match(/^[a-z0-9-]+$/)) {
    docsError(`has invalid @see:${ref} subref "${subref}"`, node, filePath)
  }

  return {
    key: "see",
    ref: ref,
    subref: subref,
  }
}

function parseReferenceComment(node, filePath) {
  const { examples, overviews, text } = extractExamples(node?.text ?? "", nodeLocation(node, filePath))
  const docLines = []
  const rules = []
  let omit = false

  text.split("\n").forEach((line) => {
    const trimmed = line.trim()

    if (trimmed === "@omit") {
      omit = true
    }
    else if (trimmed.startsWith("@")) {
      rules.push(parseReferenceRule(trimmed, node, filePath))
    }
    else {
      docLines.push(line)
    }
  })

  return {
    doc: docLines.join("\n").trim(),
    rules: rules,
    examples: examples,
    overviews: overviews,
    omit: omit,
  }
}

// An example may be declared on the rule, its section (@group/@scale), or the
// page (@category); the most specific one wins. Params never merge across
// levels — the winning @example is used as-is.
function resolveExamples(ruleComment, section, pageComment) {
  const candidates = [ruleComment, section?.comment, pageComment]

  for (const candidate of candidates) {
    if (candidate?.examples?.length) return candidate.examples
  }

  return []
}

function inlineSeeMarkdown(ref, subref, references, node, filePath) {
  if (["category", "group", "scale", "property-group", "property-scale", "recipe"].includes(ref)) {
    const reference = references?.[ref]?.get(subref)
    if (!reference) {
      docsError(`references unknown @see:${ref}:${subref}`, node, filePath)
    }
    return `[${reference.title}](${reference.href})`
  }

  return `[${ref}](${subref})`
}

// Replace every inline {@see:ref:subref} in a Markdown fragment with a link.
function resolveInlineSee(markdown, references, node, filePath) {
  if (!markdown) return ""

  const result = markdown.replace(/\{@see:([^:}]+):([^}]+)\}/g, (_match, ref, subref) => {
    return inlineSeeMarkdown(ref, subref, references, node, filePath)
  })

  if (result.match(/\{@see:[^}]+\}/)) {
    docsError("has invalid inline @see reference", node, filePath)
  }

  return result
}

function referenceDocToMarkdown(comment, references, node, filePath) {
  if (!comment) return ""

  let doc = resolveInlineSee(comment.doc, references, node, filePath)

  const seeRules = comment.rules.filter((rule) => rule.key === "see")
  if (seeRules.length > 0) {
    const links = seeRules.map((rule) => inlineSeeMarkdown(rule.ref, rule.subref, references, node, filePath))
    doc = `${doc}\n\nSee also: ${links.join(", ")}`.trim()
  }

  return doc
}

function ruleClassNames(rule) {
  const names = []
  const seen = new Set()
  const matches = rule.selector?.matchAll(/\.(-?[_a-zA-Z]+[_a-zA-Z0-9-]*)/g) ?? []

  for (const match of matches) {
    if (!seen.has(match[1])) {
      names.push(match[1])
      seen.add(match[1])
    }
  }

  return names
}

function parseReferenceFile(filePath, directory) {
  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })
  const nodes = ast.nodes ?? []
  const firstNode = nodes.find((node) => node.type !== "comment" || normalizeComment(node.text) !== "")

  if (firstNode?.type !== "comment") {
    docsError("must start with a documentation comment", firstNode, filePath)
  }

  const pageComment = parseReferenceComment(firstNode, filePath)
  const categoryRules = pageComment.rules.filter((rule) => rule.key === "category")
  if (categoryRules.length !== 1) {
    docsError("must define exactly one @category rule in its top-level comment", firstNode, filePath)
  }
  if (pageComment.overviews.length > 0) {
    docsError("uses @overview outside of a @group/@scale comment", firstNode, filePath)
  }
  if (pageComment.omit) {
    docsError("uses @omit on the top-level comment (it only applies to a rule)", firstNode, filePath)
  }

  const sections = []
  const ungroupedRules = []
  const page = {
    directory: directory,
    sourcePath: filePath,
    fileName: path.basename(filePath),
    basename: path.basename(filePath, ".css"),
    category: categoryRules[0],
    pageComment: pageComment,
    sections: sections,
    ungroupedRules: ungroupedRules,
  }
  let currentSection = null
  let pendingRuleComment = null

  nodes.forEach((node) => {
    if (node === firstNode) return

    if (node.type === "comment") {
      const comment = parseReferenceComment(node, filePath)
      const groupRules = comment.rules.filter((rule) => rule.key === "group" || rule.key === "scale")
      const categoryRules = comment.rules.filter((rule) => rule.key === "category")

      if (categoryRules.length > 0) {
        docsError("uses @category outside the top-level comment", node, filePath)
      }

      if (groupRules.length > 1) {
        docsError("defines more than one @group/@scale rule", node, filePath)
      }

      if (comment.overviews.length > 0 && groupRules.length === 0) {
        docsError("uses @overview outside of a @group/@scale comment", node, filePath)
      }

      if (comment.omit && groupRules.length > 0) {
        docsError("uses @omit on a @group/@scale comment (it only applies to a rule)", node, filePath)
      }

      if (groupRules.length === 1) {
        currentSection = {
          kind: groupRules[0].key,
          name: groupRules[0].name,
          title: groupRules[0].title,
          comment: comment,
          sourceNode: node,
          rules: [],
        }
        sections.push(currentSection)
        pendingRuleComment = null
      }
      else {
        pendingRuleComment = comment
      }

      return
    }

    if (node.type !== "rule" && node.type !== "atrule") {
      pendingRuleComment = null
      return
    }

    if (directory !== "base" && !currentSection) {
      docsError("must appear after a @group or @scale comment", node, filePath)
    }

    const entry = {
      selector: node.selector ?? node.name,
      classNames: node.type === "rule" ? ruleClassNames(node) : [],
      css: node.toString().trim(),
      comment: pendingRuleComment,
      omit: pendingRuleComment?.omit ?? false,
      examples: resolveExamples(pendingRuleComment, currentSection, pageComment),
      sourceNode: node,
    }

    if (currentSection) {
      currentSection.rules.push(entry)
    }
    else {
      ungroupedRules.push(entry)
    }

    pendingRuleComment = null
  })

  return page
}

function getReferenceData(rootDir) {
  const order = ["base", "components", "utilities"]
  const directories = order.map((name) => ({
    name: name,
    title: humanize(name),
    overviewDoc: "",
    pages: [],
  }))

  directories.forEach((directory) => {
    const directoryPath = path.join(rootDir, directory.name)
    if (!fs.existsSync(directoryPath)) return

    directory.overviewDoc = readLeadingComment(path.join(directoryPath, "index.css"), normalizeComment)

    fs.readdirSync(directoryPath, { withFileTypes: true }).forEach((entry) => {
      if (!entry.isFile() || !entry.name.endsWith(".css") || entry.name === "index.css") return

      const fullPath = path.join(directoryPath, entry.name)

      // Files declaring @property-group are Custom Properties pages, not
      // reference pages; getComponentPropertyPages() picks them up.
      if (declaredPropertyGroupName(fullPath)) return

      const page = directory.name === "components"
        ? parseComponentFile(fullPath)
        : parseReferenceFile(fullPath, directory.name)

      directory.pages.push(page)
    })

    directory.pages.sort(importOrderComparator(importOrder(directoryPath), (page) => page.fileName))
  })

  return directories
}

function referenceHref(page) {
  return `/docs/reference/${page.directory}/${page.basename}.html`
}

function referenceIndexHref(directory) {
  return `/docs/reference/${directory.name}/index.html`
}

function buildReferenceIndex(directories) {
  const references = {
    category: new Map(),
    group: new Map(),
    scale: new Map(),
  }

  directories.forEach((directory) => {
    directory.pages.forEach((page) => {
      if (references.category.has(page.category.name)) {
        docsError(`defines duplicate @category:${page.category.name}`, null, page.sourcePath)
      }

      references.category.set(page.category.name, {
        title: page.category.title,
        href: referenceHref(page),
      })

      const sections = page.sections ?? []
      sections.forEach((section) => {
        if (references[section.kind].has(section.name)) {
          docsError(`defines duplicate @${section.kind}:${section.name}`, section.sourceNode, page.sourcePath)
        }

        references[section.kind].set(section.name, {
          title: section.title,
          href: `${referenceHref(page)}#${slugify(section.title)}`,
        })
      })
    })
  })

  return references
}

// Build cross-reference maps for the Custom Properties pages: property groups
// (a whole page of related properties) and property scales (a single subsection
// within a page).  Both are targetable via @see:property-group:<name> and
// @see:property-scale:<name>.
function buildPropertyReferences(propPages, referenceDirectories = []) {
  const groupMap = new Map()
  const scaleMap = new Map()

  propPages.forEach((page) => {
    const href = `/docs/properties/${page.id}.html`

    if (groupMap.has(page.id)) {
      docsError(`defines duplicate property group "${page.id}"`, null, page.sourcePath)
    }
    groupMap.set(page.id, { title: page.title, href })

    const headings = computePropertyPageHeadings(page)
    headings.sections.forEach((section) => {
      scaleMap.set(section.name, {
        title: section.sectionTitle,
        href: section.titleId ? `${href}#${section.titleId}` : href,
      })
    })
  })

  // Embedded sections rendered at the bottom of component reference pages.
  referenceDirectories.forEach((directory) => {
    directory.pages.forEach((page) => {
      const sections = page.propertySections ?? []
      sections.forEach((section) => {
        if (groupMap.has(section.groupName)) {
          docsError(`defines duplicate property group "${section.groupName}"`, null, page.sourcePath)
        }
        groupMap.set(section.groupName, {
          title: page.category.title,
          href: `${referenceHref(page)}#custom-properties`,
        })
      })
    })
  })

  return { "property-group": groupMap, "property-scale": scaleMap }
}

// Recipes are authored Markdown pages under site/recipes/. Each `.md` file
// except index.md is one recipe: its first H1 is the page title and nav text,
// and its filename (without extension) is the slug used by @see:recipe:<slug>.
function getRecipePages() {
  if (!fs.existsSync(recipesDir)) return []

  return fs.readdirSync(recipesDir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith(".md") && entry.name !== "index.md")
    .map((entry) => entry.name)
    .sort()
    .map((fileName) => {
      const sourcePath = path.join(recipesDir, fileName)
      // A numeric filename prefix (eg 01-) only orders the page in the nav; it
      // is not part of the slug or the URL.
      const basename = fileName.replace(/^\d+-/, "").replace(/\.md$/, "")

      return {
        basename: basename,
        title: deriveTitle(fs.readFileSync(sourcePath, "utf8"), sourcePath),
        href: `/recipes/${basename}.html`,
        sourcePath: sourcePath,
      }
    })
}

// Cross-reference map for recipe pages, targetable via @see:recipe:<slug>.
function buildRecipeReferences(recipePages) {
  const recipeMap = new Map()

  recipePages.forEach((page) => {
    if (recipeMap.has(page.basename)) {
      docsError(`defines duplicate recipe "${page.basename}"`, null, page.sourcePath)
    }
    recipeMap.set(page.basename, { title: page.title, href: page.href })
  })

  return { recipe: recipeMap }
}

// The heading tokens for a rule: [".ba"] or [".x", ".y"], or the raw selector
// for rules without classes (e.g. base element rules like `code, kbd, samp`).
function ruleHeadingTokens(entry) {
  if (entry.classNames.length > 0) {
    return entry.classNames.map((name) => `.${name}`)
  }

  return [entry.selector.replace(/\s+/g, " ").trim()]
}

function ruleHeadingHtml(entry) {
  return ruleHeadingTokens(entry).map((token) => esc(token)).join(", ")
}

// Assign a stable, unique id for a heading, deduping identical slugs within a
// page by appending -1, -2, and so on.
function uniqueHeadingId(text, seen) {
  let id = slugify(text)

  if (seen[id] == null) {
    seen[id] = 0
  } else {
    seen[id] += 1
    id = `${id}-${seen[id]}`
  }

  return id
}

// Render a Markdown fragment (doc-comment prose) to an HTML string.
function renderMarkdownFragment(markdown) {
  return markdown ? renderMarkdown(markdown).html : ""
}

// Build the view model for one reference rule (one CSS class), passed to _rule.ejs.
function buildRuleModel(entry, references, filePath, headingSeen) {
  const className = entry.classNames[0] ?? entry.selector

  return {
    id: uniqueHeadingId(ruleHeadingTokens(entry).join(", "), headingSeen),
    headingHtml: ruleHeadingHtml(entry),
    docHtml: renderMarkdownFragment(referenceDocToMarkdown(entry.comment, references, entry.sourceNode, filePath)),
    cssHtml: `<pre><code class="language-css">${highlight(entry.css, "css")}</code></pre>`,
    examples: entry.examples.length ? buildExamples(entry.examples, className, filePath) : [],
  }
}

// Parse a component file's top comment, preserving source order of Markdown
// prose and @example/@overview blocks so previews render in place.  @-rule
// directives (@category, @see, @omit) are stripped from the Markdown and
// returned separately.
function parseComponentComment(node, filePath) {
  const segments = extractOrdered(node?.text ?? "", nodeLocation(node, filePath))
  const rules = []
  const keptSegments = []
  let omit = false

  segments.forEach((segment) => {
    if (segment.kind !== "markdown") {
      keptSegments.push(segment)
      return
    }

    const docLines = []
    segment.text.split("\n").forEach((line) => {
      const trimmed = line.trim()

      if (trimmed === "@omit") {
        omit = true
      } else if (trimmed.startsWith("@")) {
        rules.push(parseReferenceRule(trimmed, node, filePath))
      } else {
        docLines.push(line)
      }
    })

    const text = docLines.join("\n").trim()
    if (text) {
      keptSegments.push({ kind: "markdown", text })
    }
  })

  return { segments: keptSegments, rules: rules, omit: omit }
}

// Parse a component file (src/css/components/*.css, excluding property-group
// files).  Components are documented free-form: the top @category comment is
// the page prose (Markdown, with @example previews rendered in place).
function parseComponentFile(filePath) {
  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })

  const firstNode = ast.nodes.find((node) => node.type !== "comment" || normalizeComment(node.text) !== "")
  if (firstNode?.type !== "comment") {
    docsError("must start with a documentation comment", firstNode, filePath)
  }

  const comment = parseComponentComment(firstNode, filePath)
  const categoryRules = comment.rules.filter((rule) => rule.key === "category")
  if (categoryRules.length !== 1) {
    docsError("must define exactly one @category rule in its top-level comment", firstNode, filePath)
  }
  if (comment.segments.some((segment) => segment.kind === "overview")) {
    docsError("uses @overview outside of a @group/@scale comment", firstNode, filePath)
  }
  if (comment.omit) {
    docsError("uses @omit on the top-level comment (it only applies to a rule)", firstNode, filePath)
  }

  return {
    kind: "component",
    directory: "components",
    sourcePath: filePath,
    fileName: path.basename(filePath),
    basename: path.basename(filePath, ".css"),
    category: categoryRules[0],
    segments: comment.segments,
    rules: comment.rules,
    propertySections: collectPropertySections(filePath),
  }
}

// Build a component page as HTML via component.ejs, plus its TOC.  Markdown
// segments and @example previews are rendered in source order; a sentinel per
// example keeps heading ids and the TOC consistent across a single Markdown
// render, then the sentinels are replaced with the preview HTML.
// Render the "recommended"/"discouraged" customization badge for a property, or
// nothing when the property has no customization guidance.
function customizationBadge(customization) {
  if (customization === "recommended") {
    return ` <span class="customization-recommendation customization-recommended" title="You are encouraged to override this property as part of customizing the framework to your design needs">Recommend override</span>`
  }
  if (customization === "discouraged") {
    return ` <span class="customization-recommendation customization-discouraged" title="You should not change this property since it's based on other properties; instead override the properties this one uses">Do not override</span>`
  }
  return ""
}

// Render embedded "Custom Properties" sections (collected from marked :root /
// @scope blocks by collectPropertySections) as HTML plus TOC entries.  Each
// section keeps the stable id "custom-properties" that buildPropertyReferences
// links cross-references to.
function renderEmbeddedProperties(sections, references, sourcePath) {
  const htmlParts = []
  const toc = []

  sections.filter((section) => section.visibility !== "private").forEach((section) => {
    const headingSeen = {}
    const properties = (section.properties ?? []).map((prop) => ({
      id: uniqueHeadingId(prop.name, headingSeen),
      name: prop.name,
      customization: prop.customization,
      isColor: prop.isColor,
      docHtml: renderMarkdownFragment(resolveInlineSee(prop.doc, references, null, sourcePath)),
      cssHtml: `<pre><code class="language-css">${highlight(prop.definition, "css")}</code></pre>`,
    }))

    const parts = ["<h2 id=\"custom-properties\">Custom Properties</h2>"]
    const sectionDoc = renderMarkdownFragment(resolveInlineSee(section.doc, references, null, sourcePath))
    if (sectionDoc) parts.push(sectionDoc)

    properties.forEach((prop) => {
      parts.push(`<h3 id="${prop.id}"><code>${prop.name}</code>${customizationBadge(prop.customization)}</h3>`)
      if (prop.isColor) {
        parts.push(`<span class="swatch" style="background-color: var(${prop.name})" title="var(${prop.name})" aria-hidden="true"></span>`)
      }
      if (prop.docHtml) parts.push(prop.docHtml)
      parts.push(prop.cssHtml)
    })

    htmlParts.push(parts.join("\n"))
    toc.push({ text: "Custom Properties", id: "custom-properties" })
  })

  return { html: htmlParts.join("\n"), toc: toc }
}

function renderComponentPage(page, references) {
  const parts = []
  const previews = []

  page.segments.forEach((segment) => {
    if (segment.kind === "markdown") {
      parts.push(resolveInlineSee(segment.text, references, null, page.sourcePath))
    } else if (segment.kind === "example") {
      const index = previews.length
      parts.push(`BLOK-EXAMPLE-SLOT-${index}`)
      previews.push(renderExamplePreview(segment.block))
    }
  })

  let markdown = parts.join("\n\n")

  const seeRules = page.rules.filter((rule) => rule.key === "see")
  if (seeRules.length > 0) {
    const links = seeRules.map((rule) => inlineSeeMarkdown(rule.ref, rule.subref, references, null, page.sourcePath))
    markdown = `${markdown}\n\nSee also: ${links.join(", ")}`.trim()
  }

  const renderedDoc = renderMarkdown(markdown)

  let bodyHtml = renderedDoc.html
  previews.forEach((previewHtml, index) => {
    bodyHtml = bodyHtml.split(`<p>BLOK-EXAMPLE-SLOT-${index}</p>`).join(previewHtml)
  })

  const embedded = renderEmbeddedProperties(page.propertySections ?? [], references, page.sourcePath)
  if (embedded.html) {
    bodyHtml = `${bodyHtml}\n${embedded.html}`
  }

  const model = {
    id: uniqueHeadingId(page.category.title, {}),
    title: page.category.title,
    docHtml: bodyHtml,
  }

  const html = ejs.render(fs.readFileSync(componentTplPath, "utf8"), model, { filename: componentTplPath })

  return { html: html, toc: renderedDoc.toc.concat(embedded.toc) }
}

// Build a reference page as HTML via reference.ejs (+ _rule.ejs), plus its TOC.
// Doc-comment prose stays Markdown; headings, CSS and examples are structural.
function renderReferencePage(page, references) {
  if (page.kind === "component") {
    return renderComponentPage(page, references)
  }

  const headingSeen = {}

  const model = {
    id: uniqueHeadingId(page.category.title, headingSeen),
    title: page.category.title,
    docHtml: renderMarkdownFragment(referenceDocToMarkdown(page.pageComment, references, null, page.sourcePath)),
    ungrouped: page.ungroupedRules.filter((entry) => !entry.omit).map((entry) => buildRuleModel(entry, references, page.sourcePath, headingSeen)),
    sections: page.sections.map((section) => ({
      id: uniqueHeadingId(section.title, headingSeen),
      title: section.title,
      docHtml: renderMarkdownFragment(referenceDocToMarkdown(section.comment, references, section.sourceNode, page.sourcePath)),
      overviews: section.comment.overviews.length
        ? buildOverviews(
            section.comment.overviews,
            section.rules.flatMap((entry) => entry.classNames),
            page.sourcePath,
          )
        : [],
      rules: section.rules.filter((entry) => !entry.omit).map((entry) => buildRuleModel(entry, references, page.sourcePath, headingSeen)),
    })),
  }

  const html = ejs.render(fs.readFileSync(referenceTplPath, "utf8"), model, { filename: referenceTplPath })
  const toc = model.sections.map((section) => ({ text: section.title, id: section.id }))

  return { html: html, toc: toc }
}

// Build a reference directory's overview page as HTML via reference-overview.ejs,
// plus its TOC. The leading comment prose stays Markdown; the rest is structural.
function renderReferenceOverview(directory, references, sourcePath) {
  const headingSeen = {}

  const overviewDoc = directory.overviewDoc
    ? referenceDocToMarkdown({ doc: directory.overviewDoc, rules: [] }, references, null, sourcePath)
    : ""

  const model = {
    id: uniqueHeadingId(directory.title, headingSeen),
    title: directory.title,
    overviewDocHtml: renderMarkdownFragment(overviewDoc),
    pagesId: directory.pages.length > 0 ? uniqueHeadingId("Pages", headingSeen) : null,
    pages: directory.pages.map((page) => ({
      title: page.category.title,
      href: referenceHref(page),
    })),
  }

  const html = ejs.render(fs.readFileSync(referenceOverviewTplPath, "utf8"), model, { filename: referenceOverviewTplPath })
  const toc = model.pages.length > 0 ? [{ text: "Pages", id: model.pagesId }] : []

  return { html: html, toc: toc }
}

// Derive a title from the markdown source: first H1, else the file name.
function deriveTitle(markdown, sourcePath) {
  const match = markdown.match(/^#\s+(.+)$/m)
  if (match) {
    return match[1].trim()
  }
  return path.basename(sourcePath, path.extname(sourcePath))
}

// Render a component-example preview (the BLOK-scoped canvas plus the
// highlighted source) exactly as component reference pages do. Shared by
// renderComponentPage and by `preview` fences in authored Markdown.
let componentExampleTemplate = null
function renderExamplePreview(block) {
  if (componentExampleTemplate === null) {
    componentExampleTemplate = fs.readFileSync(componentExampleTplPath, "utf8")
  }

  return ejs.render(componentExampleTemplate, buildComponentExample(block), { filename: componentExampleTplPath })
}

// Render markdown to HTML, assigning stable ids to every heading and
// collecting an H2/H3 table of contents for the page.  A fenced code block whose
// info string includes `preview` (eg ```html preview) renders a live preview
// instead of a plain code block, so authored pages can mix prose and previews.
function renderMarkdown(markdown) {
  const seen = {}
  const toc = []
  const previews = []
  const marked = new Marked({
    walkTokens(token) {
      if (token.type !== "heading") {
        return
      }

      const id = uniqueHeadingId(token.text, seen)
      token.headingId = id

      if (token.depth === 2) {
        toc.push({ text: token.text, id: id })
      }
    },
    renderer: {
      heading(token) {
        const text = this.parser.parseInline(token.tokens)
        return `<h${token.depth} id="${token.headingId}">${text}</h${token.depth}>\n`
      },
      code(token) {
        const info = (token.lang || "").trim()
        const params = info.split(/\s+/).filter(Boolean)

        if (params.includes("preview")) {
          const index = previews.length
          const lang = params.find((param) => param !== "preview") || "html"
          previews.push(renderExamplePreview({ body: token.text, lang: lang }))
          return `<p>BLOK-PREVIEW-SLOT-${index}</p>\n`
        }

        const langClass = info ? ` class="language-${info}"` : ""
        return `<pre><code${langClass}>${highlight(token.text, info)}</code></pre>\n`
      },
    },
  })

  let html = marked.parse(markdown)

  previews.forEach((previewHtml, index) => {
    html = html.split(`<p>BLOK-PREVIEW-SLOT-${index}</p>`).join(previewHtml)
  })

  return { html: html, toc: toc }
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
}

// Output path (absolute URL) for a generated page, eg "/docs/index.html".
function urlForOutput(outputPath) {
  return "/" + path.relative(outputDir, outputPath).split(path.sep).join("/")
}

// The eyebrow above a page's title is the nav section that links to it.
function findEyebrow(nav, currentPath) {
  const base = currentPath.split("#")[0]

  for (const section of nav.sections) {
    if (section.links.some((link) => link.href.split("#")[0] === base)) {
      return section.heading
    }
  }

  return ""
}

// Files under a top-level section (docs/, overview/, recipes/, js/, and any
// future section added to site/nav.json) use the three-column documentation
// template. They are sibling sections of the published site.
function pathSection(value) {
  return value.split(path.sep).join("/").replace(/^\/+/, "").split("/")[0]
}

function isDocsPage(relative) {
  return topNav.sections.some((section) => pathSection(section.href) === pathSection(relative))
}

// The top-level section that contains `currentPath`, if any.
function findTopNavSection(currentPath) {
  const base = currentPath.split("#")[0]

  return topNav.sections.find((section) => {
    const href = section.href.split("#")[0]

    if (base === href) {
      return true
    }

    const directory = href.slice(0, href.lastIndexOf("/") + 1)
    if (directory === "/" || directory === "") {
      return false
    }
    return base.startsWith(directory)
  })
}

// Load a section's sidebar nav (eg site/overview/nav.json). Sections without
// one get an empty sidebar.
function loadNav(section) {
  const navPath = path.join(siteDir, section, "nav.json")
  if (!fs.existsSync(navPath)) {
    return { sections: [] }
  }
  return JSON.parse(fs.readFileSync(navPath, "utf8"))
}

function loadTopNav() {
  const navPath = path.join(siteDir, "nav.json")
  if (!fs.existsSync(navPath)) {
    return { sections: [] }
  }
  return JSON.parse(fs.readFileSync(navPath, "utf8"))
}

// Copy a source file into outputDir under `relative`, creating parent dirs.
function copyAsset(sourcePath, relative) {
  const outputPath = path.join(outputDir, relative)
  ensureDir(path.dirname(outputPath))
  fs.copyFileSync(sourcePath, outputPath)
  console.log(`Copied ${relative}`)
}

// Bundle the doc-site JavaScript. BLOK's JS is imported and defineAll() is
// called inside site/index.js, so the site controls when elements are defined.
function bundleSiteJs() {
  if (!fs.existsSync(siteJsPath)) {
    console.log(`No site JavaScript found at ${siteJsPath}; skipping site JS bundle.`)
    return
  }

  console.log(`Bundling doc-site JavaScript from: ${siteJsPath}`)

  return esbuild.build({
    entryPoints: [siteJsPath],
    outfile: siteJsOutputPath,
    bundle: true,
    format: "esm",
  })
    .then(() => {
      console.log(`Successfully built doc-site JavaScript to: ${siteJsOutputPath}`)
    })
    .catch((error) => {
      console.error("Error building doc-site JavaScript:", error)
      process.exit(1)
    })
}

// Render one docs page through a template, write it into outputDir, and log it.
function writeDocPage({ relative, outputPath, title, body, toc, nav, template }) {
  ensureDir(path.dirname(outputPath))

  const currentPath = urlForOutput(outputPath)
  const currentSection = findTopNavSection(currentPath)
  const topNavItems = topNav.sections.map((section) => ({
    text: section.heading,
    href: section.href,
    current: section === currentSection,
  }))
  let eyebrow = findEyebrow(nav, currentPath)
  if (!eyebrow && currentSection) {
    eyebrow = currentSection.heading
  }

  const html = ejs.render(template, {
    title: title,
    blokCss: blokCssHref,
    siteJs: siteJsHref,
    stylesCss: stylesCssHref,
    body: body,
    toc: toc,
    nav: nav,
    topNav: topNavItems,
    currentPath: currentPath,
    eyebrow: eyebrow,
  }, {
    filename: isDocsPage(relative) ? docsTplPath : layoutPath,
  })

  fs.writeFileSync(outputPath, html)
  console.log(`Rendered ${relative} -> ${path.relative(outputDir, outputPath)}`)
}

// Assemble the Docs sidebar: any authored sections from site/docs/nav.json,
// followed by the generated Custom Properties and CSS reference sections.
function buildNavSections(nav, propLinks, referenceSections) {
  const authored = nav.sections.filter((section) => section.heading !== "Reference")
  return {
    sections: [
      ...authored,
      {
        heading: "Custom Properties",
        links: [
          { text: "Overview", href: "/docs/properties/index.html" },
          ...propLinks,
        ],
      },
      ...referenceSections,
    ],
  }
}

// Recipes get their own sidebar. Recipe pages show only the recipe list, not
// the Docs sections.
function buildRecipesNav(recipePages) {
  return {
    sections: [
      {
        heading: "Recipes",
        links: [
          { text: "Overview", href: "/recipes/index.html" },
          ...recipePages.map((page) => ({ text: page.title, href: page.href })),
        ],
      },
    ],
  }
}

// Render the "Custom Properties" overview page, sourced from the leading
// comment in properties/index.css.
function renderPropertiesOverview(propOverviewDoc, propLinks, nav, docsTpl) {
  const relative = `docs/properties/index.md`
  const outputPath = path.join(outputDir, relative.replace(/\.md$/i, ".html"))

  const headingSeen = {}
  const overviewModel = {
    id: uniqueHeadingId("Custom Properties", headingSeen),
    title: "Custom Properties",
    overviewDocHtml: renderMarkdownFragment(propOverviewDoc),
    pagesId: propLinks.length > 0 ? uniqueHeadingId("Pages", headingSeen) : null,
    pages: propLinks.map((link) => ({ title: link.text, href: link.href })),
  }
  const overviewHtml = ejs.render(fs.readFileSync(referenceOverviewTplPath, "utf8"), overviewModel, { filename: referenceOverviewTplPath })
  const overviewToc = overviewModel.pages.length > 0 ? [{ text: "Pages", id: overviewModel.pagesId }] : []

  writeDocPage({
    relative: relative,
    outputPath: outputPath,
    title: overviewModel.title,
    body: overviewHtml,
    toc: overviewToc,
    nav: nav,
    template: docsTpl,
  })
}

// Render the Recipes overview page: the authored intro in
// site/recipes/index.md (minus its H1, which the template renders as the page
// title), followed by a list of every recipe.
function renderRecipesOverview(recipePages, references, recipesNav, docsTpl) {
  const relative = "recipes/index.md"
  const outputPath = path.join(outputDir, relative.replace(/\.md$/i, ".html"))
  const introMarkdown = fs.existsSync(recipesIndexPath)
    ? fs.readFileSync(recipesIndexPath, "utf8").replace(/^#\s+.+$/m, "").trim()
    : ""

  const headingSeen = {}
  const overviewModel = {
    id: uniqueHeadingId("Recipes", headingSeen),
    title: "Recipes",
    overviewDocHtml: renderMarkdown(resolveInlineSee(introMarkdown, references, null, recipesIndexPath)).html,
    pagesHeading: "Recipes",
    pagesId: recipePages.length > 0 ? uniqueHeadingId("Recipes", headingSeen) : null,
    pages: recipePages.map((page) => ({ title: page.title, href: page.href })),
  }
  const overviewHtml = ejs.render(fs.readFileSync(referenceOverviewTplPath, "utf8"), overviewModel, { filename: referenceOverviewTplPath })
  const overviewToc = overviewModel.pages.length > 0 ? [{ text: "Recipes", id: overviewModel.pagesId }] : []

  writeDocPage({
    relative: relative,
    outputPath: outputPath,
    title: overviewModel.title,
    body: overviewHtml,
    toc: overviewToc,
    nav: recipesNav,
    template: docsTpl,
  })
}

function generate() {
  if (!fs.existsSync(cssPath)) {
    console.error(`Expected built CSS at ${cssPath}. Run bin/build first.`)
    process.exit(1)
  }

  if (!fs.existsSync(jsPath)) {
    console.error(`Expected built custom elements at ${jsPath}. Run bin/build first.`)
    process.exit(1)
  }

  if (!fs.existsSync(siteDir)) {
    console.error(`No site content found at ${siteDir}.`)
    process.exit(1)
  }

  ensureDir(outputDir)

  // GitHub Pages runs Jekyll by default; .nojekyll disables it so every
  // generated file is served as-is.
  fs.writeFileSync(path.join(outputDir, ".nojekyll"), "")

  // Always ship the freshly built stylesheet alongside the docs. JavaScript is
  // bundled separately from site/index.js into /index.js.
  copyAsset(cssPath, "blok.css")

  const layout = fs.readFileSync(layoutPath, "utf8")
  const docsTpl = fs.readFileSync(docsTplPath, "utf8")
  topNav = loadTopNav()
  const docsAuthoredNav = loadNav("docs")

  // Recipes are authored Markdown; collect them before the reference pages so
  // CSS comments can cross-reference them with @see:recipe:<slug>.
  const recipePages = getRecipePages()

  // Generate Custom Properties and CSS reference nav sections.
  const propPages = getPropertiesData(propsDir).concat(getComponentPropertyPages(path.join(cssDir, "components")))
  stripPrivateProperties(propPages)
  const propOverviewDoc = readLeadingComment(path.join(propsDir, "index.css"), cleanDoc)
  const propLinks = propPages.map((page) => ({
    text: page.title,
    href: `/docs/properties/${page.id}.html`,
  }))
  const referenceDirectories = getReferenceData(cssDir)
  const references = buildReferenceIndex(referenceDirectories)
  Object.assign(references, buildPropertyReferences(propPages, referenceDirectories), buildRecipeReferences(recipePages))
  const referenceSections = referenceDirectories.map((directory) => ({
    heading: directory.title,
    links: [
      { text: "Overview", href: referenceIndexHref(directory) },
      ...directory.pages.map((page) => ({
        text: page.category.title,
        href: referenceHref(page),
      })),
    ],
  }))

  const docsNav = buildNavSections(docsAuthoredNav, propLinks, referenceSections)
  const recipesNav = buildRecipesNav(recipePages)

  // JavaScript pages are generated from the JSDoc in src/js.
  const jsPages = getJsPages(jsSrcDir)
  const jsReferences = buildJsReferences(jsPages)
  const jsNav = buildJsNav(jsPages)

  // Every top-level section gets the sidebar declared in its own nav.json,
  // unless it is one of the generated sections below.
  const sectionNavs = {}
  topNav.sections.forEach((section) => {
    const name = pathSection(section.href)
    sectionNavs[name] = loadNav(name)
  })
  sectionNavs.docs = docsNav
  sectionNavs.recipes = recipesNav
  sectionNavs.js = jsNav
  const jsContext = {
    jsReferences: jsReferences,
    cssReferences: references,
    renderMarkdown: renderMarkdown,
    resolveInlineSee: resolveInlineSee,
    slugify: slugify,
  }

  // The Custom Properties section gets a top-level overview page.
  renderPropertiesOverview(propOverviewDoc, propLinks, docsNav, docsTpl)

  // Recipes are authored Markdown; their overview page lists every recipe.
  renderRecipesOverview(recipePages, references, recipesNav, docsTpl)

  // The JavaScript overview is authored Markdown plus a generated list of pages.
  const jsOverviewMarkdown = fs.existsSync(jsOverviewPath)
    ? fs.readFileSync(jsOverviewPath, "utf8")
    : ""
  const jsOverviewTitle = jsOverviewMarkdown ? deriveTitle(jsOverviewMarkdown, jsOverviewPath) : "JavaScript"
  const jsOverviewIntro = jsOverviewMarkdown.replace(/^#\s+.+$/m, "").trim()
  const jsOverview = renderJsOverview(jsPages, jsContext, {
    title: jsOverviewTitle,
    introMarkdown: jsOverviewIntro,
    sourcePath: jsOverviewPath,
  })
  writeDocPage({
    relative: "js/index.md",
    outputPath: path.join(outputDir, "js/index.html"),
    title: jsOverviewTitle,
    body: jsOverview.html,
    toc: jsOverview.toc,
    nav: jsNav,
    template: docsTpl,
  })

  jsPages.forEach((page) => {
    const rendered = renderJsPage(page, jsContext)

    writeDocPage({
      relative: `js/${page.name}.md`,
      outputPath: path.join(outputDir, "js", `${page.name}.html`),
      title: page.title,
      body: rendered.html,
      toc: rendered.toc,
      nav: jsNav,
      template: docsTpl,
    })
  })

  // Process properties pages as if they were markdown files in siteDir.
  propPages.forEach((page) => {
    const relative = `docs/properties/${page.id}.md`
    const rendered = renderPropertiesPage(page, references)
    const template = isDocsPage(relative) ? docsTpl : layout

    writeDocPage({
      relative: relative,
      outputPath: path.join(outputDir, relative.replace(/\.md$/i, ".html")),
      title: page.title,
      body: rendered.html,
      toc: rendered.toc,
      nav: docsNav,
      template: template,
    })
  })

  referenceDirectories.forEach((directory) => {
    // Every reference directory gets a top-level overview page, sourced from
    // the leading comment in its index.css.
    const overviewRelative = `docs/reference/${directory.name}/index.md`
    const overviewOutputPath = path.join(outputDir, overviewRelative.replace(/\.md$/i, ".html"))
    const overviewSourcePath = path.join(cssDir, directory.name, "index.css")
    const overviewRendered = renderReferenceOverview(directory, references, overviewSourcePath)

    writeDocPage({
      relative: overviewRelative,
      outputPath: overviewOutputPath,
      title: directory.title,
      body: overviewRendered.html,
      toc: overviewRendered.toc,
      nav: docsNav,
      template: docsTpl,
    })

    directory.pages.forEach((page) => {
      const relative = `docs/reference/${directory.name}/${page.basename}.md`
      const rendered = renderReferencePage(page, references)

      writeDocPage({
        relative: relative,
        outputPath: path.join(outputDir, relative.replace(/\.md$/i, ".html")),
        title: page.category.title,
        body: rendered.html,
        toc: rendered.toc,
        nav: docsNav,
        template: docsTpl,
      })
    })
  })

  collectFiles(siteDir).forEach((sourcePath) => {
    // The Recipes and JavaScript overviews are generated separately, merging
    // their authored intro with a generated list of pages.
    if (sourcePath === recipesIndexPath || sourcePath === jsOverviewPath) {
      return
    }

    const relative = path.relative(siteDir, sourcePath)
    const isMarkdown = path.extname(sourcePath).toLowerCase() === ".md"

    if (!isMarkdown) {
      if (path.basename(sourcePath) === "index.js" && path.dirname(sourcePath) === siteDir) {
        return
      }

      copyAsset(sourcePath, relative)
      return
    }

    const markdown = resolveInlineSee(fs.readFileSync(sourcePath, "utf8"), references, null, sourcePath)
    const rendered = renderMarkdown(markdown)
    const template = isDocsPage(relative) ? docsTpl : layout
    const pageNav = sectionNavs[pathSection(relative)] ?? { sections: [] }

    writeDocPage({
      relative: relative,
      outputPath: path.join(outputDir, relative.replace(/\.md$/i, ".html")),
      title: deriveTitle(markdown, sourcePath),
      body: rendered.html,
      toc: rendered.toc,
      nav: pageNav,
      template: template,
    })
  })

  console.log(`Successfully built docs to: ${outputDir}`)

  return bundleSiteJs()
}

generate()
