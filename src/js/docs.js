import fs                from "fs"
import path              from "path"
import { fileURLToPath } from "url"
import { Marked }        from "marked"
import postcss           from "postcss"
import ejs               from "ejs"
import { highlight }    from "./highlight.js"
import { extractExamples, buildExamples, buildOverviews } from "./examples.js"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const siteDir     = path.join(__dirname, "../site")
const ejsDir      = path.join(__dirname, "../ejs")
const cssPath     = path.join(__dirname, "../../dist/blok.css")
const propsDir    = path.join(__dirname, "../css/base/properties")
const cssDir      = path.join(__dirname, "../css")
const outputDir   = path.join(__dirname, "../../blok.brutrb.com")
const layoutPath  = path.join(ejsDir, "layout.ejs")
const docsTplPath = path.join(ejsDir, "docs.ejs")
const referenceTplPath = path.join(ejsDir, "reference.ejs")
const propertiesTplPath = path.join(ejsDir, "properties.ejs")
const referenceOverviewTplPath = path.join(ejsDir, "reference-overview.ejs")

// Absolute hrefs for the two stylesheets every page references.
const blokCssHref   = "/blok.css"
const stylesCssHref = "/styles.css"


// Recursively collect every file under a directory, returning absolute paths.
function collectFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })

  return entries.reduce((files, entry) => {
    const fullPath = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      return files.concat(collectFiles(fullPath))
    }

    return files.concat(fullPath)
  }, [])
}

// Turn heading text into a URL-friendly id.
function slugify(text) {
  return text
    .toLowerCase()
    .trim()
    .replace(/[^\w]+/g, "-")
    .replace(/^-+|-+$/g, "")
}

const atRuleConfig = {
  file: {
    visibility: ["private"],
  },
  property: {
    customization: ["recommended", "ok", "discouraged", "disclosure"],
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
  const normalized = normalizeComment(text)
  const allowed = atRuleConfig[kind]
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

    if (!allowed[key].includes(value)) {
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
    .replace(/@([a-z0-9-]+):([a-z0-9-]+)\s*/g, "")
    .trim()
}

function previousComment(nodes, targetNode) {
  const index = nodes.indexOf(targetNode)
  if (index < 1) return null

  const previous = nodes[index - 1]
  return previous?.type === "comment" ? previous : null
}

function formatDeclaration(node) {
  const definition = node.toString().trim()
  return definition.endsWith(";") ? definition : `${definition};`
}

// Heuristic: does this custom-property value represent a color? We only need to
// know whether to render a swatch; the browser resolves the actual value at
// runtime (including relative-color oklch(from ...) definitions).
const COLOR_FAMILIES = [
  "brand", "gray", "red", "orange", "amber", "yellow", "lime",
  "green", "teal", "cyan", "blue", "indigo", "purple", "pink",
]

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

function parsePageDocFile(filePath) {
  if (!fs.existsSync(filePath)) return ""

  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })
  const firstNode = ast.nodes.find((node) => node.type !== "comment" || cleanDoc(node.text) !== "")

  return firstNode?.type === "comment" ? cleanDoc(firstNode.text) : ""
}

// Read the leading comment from a file verbatim (only stripping comment
// framing), preserving inline {@see:...} references for later resolution.
function parseRawLeadingComment(filePath) {
  if (!fs.existsSync(filePath)) return ""

  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })
  const firstNode = ast.nodes.find((node) => node.type !== "comment" || normalizeComment(node.text) !== "")

  return firstNode?.type === "comment" ? normalizeComment(firstNode.text) : ""
}

function parsePropertiesFile(filePath) {
  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })
  const rootRules = []

  ast.walkRules((rule) => {
    if (rule.selector.trim() === ":root") {
      rootRules.push(rule)
    }
  })

  if (rootRules.length === 0) return null

  if (rootRules.length > 1) {
    docsError("must contain exactly one :root rule", rootRules[1], filePath)
  }

  const rootRule = rootRules[0]
  const fileComment = previousComment(rootRule.parent.nodes, rootRule)
  const fileRules = parseDocRules(fileComment?.text ?? "", "file", fileComment, filePath)
  const properties = []
  let propertyComment = null

  rootRule.nodes.forEach((node) => {
    if (node.type === "comment") {
      propertyComment = node
      return
    }

    if (node.type !== "decl" || !node.prop.startsWith("--")) {
      propertyComment = null
      return
    }

    const propertyRules = parseDocRules(propertyComment?.text ?? "", "property", propertyComment, filePath)

    properties.push({
      name: node.prop,
      doc: cleanDoc(propertyComment?.text ?? ""),
      definition: formatDeclaration(node),
      customization: propertyRules.customization ?? null,
      isColor: isColorValue(node.value),
    })

    propertyComment = null
  })

  return {
    fileDoc: cleanDoc(fileComment?.text ?? ""),
    visibility: fileRules.visibility ?? null,
    properties: properties,
  }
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
        pageDoc: parsePageDocFile(path.join(fullPath, "index.css")),
        subsections: subsections,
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
        })
      }
    }
  })

  return pages
}

function capitalize(word) {
  return word.slice(0,1).toUpperCase() + word.slice(1)
}

// Build a properties page as HTML via properties.ejs, plus its TOC. Doc-comment
// prose stays Markdown; headings and CSS definitions are structural HTML.
function renderPropertiesPage(pageData) {
  const headingSeen = {}

  const model = {
    id: uniqueHeadingId(pageData.title, headingSeen),
    title: pageData.title,
    pageDocHtml: renderMarkdownFragment(pageData.pageDoc),
    subsections: [],
  }

  const multiple = pageData.subsections.length > 1

  pageData.subsections.forEach((sub) => {
    const { data } = sub
    if (!data) return

    const sectionTitle = sub.fileName
      .replace(".css", "")
      .split(/-/)
      .map((word) => capitalize(word))
      .join(" ")

    model.subsections.push({
      showTitle: multiple,
      titleId: multiple ? uniqueHeadingId(sectionTitle, headingSeen) : null,
      title: sectionTitle,
      private: data.visibility === "private",
      fileDocHtml: renderMarkdownFragment(data.fileDoc),
      properties: data.properties.map((prop) => ({
        id: uniqueHeadingId(prop.name, headingSeen),
        name: prop.name,
        customization: prop.customization,
        isColor: prop.isColor,
        docHtml: renderMarkdownFragment(prop.doc),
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
    .split("-")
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
  if (["category", "group", "scale"].includes(ref)) {
    const reference = references?.[ref]?.get(subref)
    if (!reference) {
      docsError(`references unknown @see:${ref}:${subref}`, node, filePath)
    }
    return `[${reference.title}](${reference.href})`
  }

  return `[${ref}](${subref})`
}

function referenceDocToMarkdown(comment, references, node, filePath) {
  if (!comment) return ""

  let doc = comment.doc.replace(/\{@see:([^:}]+):([^}]+)\}/g, (_match, ref, subref) => {
    return inlineSeeMarkdown(ref, subref, references, node, filePath)
  })

  if (doc.match(/\{@see:[^}]+\}/)) {
    docsError("has invalid inline @see reference", node, filePath)
  }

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

function referenceDirectoryTitle(name) {
  return humanize(name)
}

function getReferenceData(rootDir) {
  const order = ["base", "components", "utilities"]
  const directories = order.map((name) => ({
    name: name,
    title: referenceDirectoryTitle(name),
    overviewDoc: "",
    pages: [],
  }))

  directories.forEach((directory) => {
    const directoryPath = path.join(rootDir, directory.name)
    if (!fs.existsSync(directoryPath)) return

    directory.overviewDoc = parseRawLeadingComment(path.join(directoryPath, "index.css"))

    fs.readdirSync(directoryPath, { withFileTypes: true }).forEach((entry) => {
      if (!entry.isFile() || !entry.name.endsWith(".css") || entry.name === "index.css") return

      directory.pages.push(parseReferenceFile(path.join(directoryPath, entry.name), directory.name))
    })

    directory.pages.sort((a, b) => a.category.title.localeCompare(b.category.title))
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

      page.sections.forEach((section) => {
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

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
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
  return ruleHeadingTokens(entry).map((token) => escapeHtml(token)).join(", ")
}

// Assign a stable, unique id per page (mirrors renderMarkdown's dedupe) now that
// rule headings are emitted directly rather than through Markdown.
function uniqueHeadingId(text, seen) {
  let id = slugify(text)

  if (seen[id] == null) {
    seen[id] = 0
  }
  else {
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

// Build a reference page as HTML via reference.ejs (+ _rule.ejs), plus its TOC.
// Doc-comment prose stays Markdown; headings, CSS and examples are structural.
function renderReferencePage(page, references) {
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

// Render markdown to HTML, assigning stable ids to every heading and
// collecting an H2/H3 table of contents for the page.
function renderMarkdown(markdown) {
  const seen = {}
  const toc = []
  const marked = new Marked({
    walkTokens(token) {
      if (token.type !== "heading") {
        return
      }

      let id = slugify(token.text)
      if (seen[id] == null) {
        seen[id] = 0
      } else {
        seen[id] += 1
        id = `${id}-${seen[id]}`
      }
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
        const lang = (token.lang || "").trim()
        const langClass = lang ? ` class="language-${lang}"` : ""
        return `<pre><code${langClass}>${highlight(token.text, lang)}</code></pre>\n`
      },
    },
  })

  return { html: marked.parse(markdown), toc: toc }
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

// Files under docs/ use the three-column documentation template.
function isDocsPage(relative) {
  const normalized = relative.split(path.sep).join("/")
  return normalized === "docs" || normalized.startsWith("docs/")
}

function loadNav() {
  const navPath = path.join(siteDir, "docs/nav.json")
  if (!fs.existsSync(navPath)) {
    return { sections: [] }
  }
  return JSON.parse(fs.readFileSync(navPath, "utf8"))
}

function generate() {
  if (!fs.existsSync(cssPath)) {
    console.error(`Expected built CSS at ${cssPath}. Run bin/build first.`)
    process.exit(1)
  }

  if (!fs.existsSync(siteDir)) {
    console.error(`No site content found at ${siteDir}.`)
    process.exit(1)
  }

  ensureDir(outputDir)

  // Always ship the freshly built stylesheet alongside the docs.
  fs.copyFileSync(cssPath, path.join(outputDir, "blok.css"))
  console.log("Copied blok.css")

  // Ship the inline-example preview styles (used only by docs pages).
  const previewCssOut = path.join(outputDir, "examples/preview.css")
  ensureDir(path.dirname(previewCssOut))
  fs.copyFileSync(path.join(__dirname, "examples/preview.css"), previewCssOut)
  console.log("Copied examples/preview.css")

  const layout = fs.readFileSync(layoutPath, "utf8")
  const docsTpl = fs.readFileSync(docsTplPath, "utf8")
  let nav = loadNav()

  // Generate Custom Properties and CSS reference nav sections.
  const propPages = getPropertiesData(propsDir)
  const propOverviewDoc = parsePageDocFile(path.join(propsDir, "index.css"))
  const propLinks = propPages.map((page) => ({
    text: page.title,
    href: `/docs/properties/${page.id}.html`,
  }))
  const referenceDirectories = getReferenceData(cssDir)
  const references = buildReferenceIndex(referenceDirectories)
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

  nav.sections = nav.sections.filter((section) => section.heading !== "Reference")
  nav.sections.splice(1, 0, {
    heading: "Custom Properties",
    links: [
      { text: "Overview", href: "/docs/properties/index.html" },
      ...propLinks,
    ],
  }, ...referenceSections)

  // The Custom Properties section gets a top-level overview page, sourced from
  // the leading comment in properties/index.css.
  {
    const relative = `docs/properties/index.md`
    const outputPath = path.join(outputDir, relative.replace(/\.md$/i, ".html"))
    ensureDir(path.dirname(outputPath))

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
    const currentPath = urlForOutput(outputPath)
    const html = ejs.render(docsTpl, {
      title: overviewModel.title,
      blokCss: blokCssHref,
      stylesCss: stylesCssHref,
      body: overviewHtml,
      toc: overviewToc,
      nav: nav,
      currentPath: currentPath,
      eyebrow: findEyebrow(nav, currentPath),
    })

    fs.writeFileSync(outputPath, html)
    console.log(`Rendered ${relative} -> ${path.relative(outputDir, outputPath)}`)
  }

  // Process properties pages as if they were markdown files in siteDir
  propPages.forEach((page) => {
    const relative = `docs/properties/${page.id}.md`
    const outputPath = path.join(outputDir, relative.replace(/\.md$/i, ".html"))
    ensureDir(path.dirname(outputPath))

    const rendered = renderPropertiesPage(page)
    const currentPath = urlForOutput(outputPath)
    const data = {
      title: page.title,
      blokCss: blokCssHref,
      stylesCss: stylesCssHref,
      body: rendered.html,
      toc: rendered.toc,
      nav: nav,
      currentPath: currentPath,
      eyebrow: findEyebrow(nav, currentPath),
    }

    const template = isDocsPage(relative) ? docsTpl : layout
    const html = ejs.render(template, data)

    fs.writeFileSync(outputPath, html)
    console.log(`Rendered ${relative} -> ${path.relative(outputDir, outputPath)}`)
  })

  referenceDirectories.forEach((directory) => {
    // Every reference directory gets a top-level overview page, sourced from
    // the leading comment in its index.css.
    {
      const relative = `docs/reference/${directory.name}/index.md`
      const outputPath = path.join(outputDir, relative.replace(/\.md$/i, ".html"))
      ensureDir(path.dirname(outputPath))

      const sourcePath = path.join(cssDir, directory.name, "index.css")
      const rendered = renderReferenceOverview(directory, references, sourcePath)
      const currentPath = urlForOutput(outputPath)
      const html = ejs.render(docsTpl, {
        title: directory.title,
        blokCss: blokCssHref,
        stylesCss: stylesCssHref,
        body: rendered.html,
        toc: rendered.toc,
        nav: nav,
        currentPath: currentPath,
        eyebrow: findEyebrow(nav, currentPath),
      })

      fs.writeFileSync(outputPath, html)
      console.log(`Rendered ${relative} -> ${path.relative(outputDir, outputPath)}`)
    }

    directory.pages.forEach((page) => {
      const relative = `docs/reference/${directory.name}/${page.basename}.md`
      const outputPath = path.join(outputDir, relative.replace(/\.md$/i, ".html"))
      ensureDir(path.dirname(outputPath))

      const rendered = renderReferencePage(page, references)
      const currentPath = urlForOutput(outputPath)
      const html = ejs.render(docsTpl, {
        title: page.category.title,
        blokCss: blokCssHref,
        stylesCss: stylesCssHref,
        body: rendered.html,
        toc: rendered.toc,
        nav: nav,
        currentPath: currentPath,
        eyebrow: findEyebrow(nav, currentPath),
      })

      fs.writeFileSync(outputPath, html)
      console.log(`Rendered ${relative} -> ${path.relative(outputDir, outputPath)}`)
    })
  })

  collectFiles(siteDir).forEach((sourcePath) => {
    const relative = path.relative(siteDir, sourcePath)
    const isMarkdown = path.extname(sourcePath).toLowerCase() === ".md"

    if (isMarkdown) {
      const outputPath = path.join(outputDir, relative.replace(/\.md$/i, ".html"))
      ensureDir(path.dirname(outputPath))

      const markdown = fs.readFileSync(sourcePath, "utf8")
      const rendered = renderMarkdown(markdown)
      const currentPath = urlForOutput(outputPath)
      const data = {
        title: deriveTitle(markdown, sourcePath),
        blokCss: blokCssHref,
        stylesCss: stylesCssHref,
        body: rendered.html,
        toc: rendered.toc,
        nav: nav,
        currentPath: currentPath,
        eyebrow: findEyebrow(nav, currentPath),
      }

      const template = isDocsPage(relative) ? docsTpl : layout
      const html = ejs.render(template, data)

      fs.writeFileSync(outputPath, html)
      console.log(`Rendered ${relative} -> ${path.relative(outputDir, outputPath)}`)
    } else {
      const outputPath = path.join(outputDir, relative)
      ensureDir(path.dirname(outputPath))
      fs.copyFileSync(sourcePath, outputPath)
      console.log(`Copied ${relative}`)
    }
  })

  console.log(`Successfully built docs to: ${outputDir}`)
}

generate()
