import fs from "fs"
import path from "path"
import { fileURLToPath } from "url"
import ejs from "ejs"
import { highlight, esc } from "./highlight.js"
import externalReferences from "./external-references.js"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const jsTplPath = path.join(__dirname, "../ejs/js.ejs")
const jsOverviewTplPath = path.join(__dirname, "../ejs/js-overview.ejs")

const CSS_REFERENCE_KINDS = [
  "category",
  "group",
  "scale",
  "property-group",
  "property-scale",
  "recipe",
]

// Recursively collect every JavaScript file under a directory.
function collectJavaScriptFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true })

  return entries.reduce((files, entry) => {
    if (entry.name === ".DS_Store") {
      return files
    }

    const fullPath = path.join(dir, entry.name)

    if (entry.isDirectory()) {
      return files.concat(collectJavaScriptFiles(fullPath))
    }

    if (entry.isFile() && entry.name.endsWith(".js")) {
      return files.concat(fullPath)
    }

    return files
  }, [])
}

// Strip the comment's leading `*` decoration while preserving indentation in
// code examples.
function normalizeComment(text) {
  return text
    .split("\n")
    .map((line) => line.replace(/^\s*\*\s?/, ""))
    .join("\n")
    .trim()
}

// Split a JSDoc comment into prose and tags. A tag owns every following line
// until the next tag, which lets multiline @attr/@property/@param/@example values
// keep their formatting.
function parseDocComment(text) {
  const tags = []
  const descriptionLines = []
  let currentTag = null

  normalizeComment(text).split("\n").forEach((line) => {
    const match = line.match(/^\s*@([A-Za-z][\w-]*)(?:\s+(.*))?$/)

    if (match) {
      currentTag = {
        name: match[1],
        value: match[2] ?? "",
        lines: [],
      }
      tags.push(currentTag)
    }
    else if (currentTag) {
      currentTag.lines.push(line)
    }
    else {
      descriptionLines.push(line)
    }
  })

  return {
    description: descriptionLines.join("\n").trim(),
    tags: tags,
  }
}

function tagValue(tag) {
  return [tag.value, ...tag.lines].join("\n").trim()
}

function tagsNamed(comment, name) {
  return comment.tags.filter((tag) => tag.name === name)
}

function parseTypedEntry(raw) {
  const match = raw.match(/^\{([^}]*)\}\s+(\S+)\s*(?:-\s*)?([\s\S]*)$/)
  if (!match) {
    return null
  }

  return {
    type: match[1].trim(),
    name: match[2].trim(),
    doc: match[3].trim(),
  }
}

function parseReturn(raw) {
  const match = raw.match(/^\{([^}]*)\}\s*([\s\S]*)$/)
  if (!match) {
    return {
      type: "",
      doc: raw.trim(),
    }
  }

  return {
    type: match[1].trim(),
    doc: match[2].trim(),
  }
}

function parseFires(raw) {
  const match = raw.match(/^(\S+)\s*([\s\S]*)$/)
  if (!match) {
    return null
  }

  return {
    name: match[1].replace(/^.*#/, ""),
    doc: match[2].trim(),
  }
}

function inferExampleLanguage(code) {
  if (/^\s*</.test(code) || /<\/[A-Za-z][\w-]*>/.test(code)) {
    return "html"
  }
  return "js"
}

function parseExample(raw) {
  let code = raw
  let caption = null

  const captionMatch = code.match(/^<caption>([\s\S]*?)<\/caption>\s*([\s\S]*)$/)
  if (captionMatch) {
    caption = captionMatch[1].trim()
    code = captionMatch[2]
  }

  code = code.replace(/^\n+|\n+$/g, "")

  let lang = inferExampleLanguage(code)
  const fence = code.match(/^```([A-Za-z0-9-]*)\n([\s\S]*?)\n```$/)
  if (fence) {
    lang = fence[1] || lang
    code = fence[2]
  }

  return {
    caption: caption,
    code: code,
    lang: lang,
  }
}

function exampleHtml(example) {
  return `<pre><code class="language-${example.lang}">${highlight(example.code, example.lang)}</code></pre>`
}

// Identify the declaration that immediately follows a doc comment.
function declarationAfter(content, end) {
  const snippet = content.slice(end).replace(/^\s+/, "")

  const classMatch = snippet.match(/^(?:export\s+)?(?:default\s+)?class\s+([A-Za-z_$][\w$]*)/)
  if (classMatch) {
    return {
      kind: "class",
      name: classMatch[1],
    }
  }

  const functionMatch = snippet.match(/^(?:export\s+)?(?:async\s+)?function\s+([A-Za-z_$][\w$]*)/)
  if (functionMatch) {
    return {
      kind: "function",
      name: functionMatch[1],
    }
  }

  const methodMatch = snippet.match(/^(static\s+)?(?:async\s+)?(get\s+|set\s+)?([#A-Za-z_$][\w$]*)\s*\(([^)]*)\)/)
  if (methodMatch) {
    const prefix = methodMatch[1] ? "static " : ""
    const accessor = methodMatch[2] ?? ""
    const name = methodMatch[3]
    const params = methodMatch[4].trim()

    return {
      kind: "method",
      name: name,
      isStatic: Boolean(methodMatch[1]),
      signature: `${prefix}${accessor}${name}(${params})`,
    }
  }

  const fieldMatch = snippet.match(/^(static\s+)?([#A-Za-z_$][\w$]*)\s*=/)
  if (fieldMatch) {
    return {
      kind: "field",
      name: fieldMatch[2],
      isStatic: Boolean(fieldMatch[1]),
      signature: `${fieldMatch[1] ? "static " : ""}${fieldMatch[2]}`,
    }
  }

  return null
}

function memberFromComment(comment, declaration) {
  return {
    kind: declaration.kind,
    name: declaration.name,
    isStatic: declaration.isStatic,
    signature: declaration.signature,
    doc: comment.description,
    params: tagsNamed(comment, "param").map((tag) => parseTypedEntry(tagValue(tag))).filter(Boolean),
    returns: tagsNamed(comment, "return").concat(tagsNamed(comment, "returns")).map((tag) => parseReturn(tagValue(tag)))[0] ?? null,
    examples: tagsNamed(comment, "example").map((tag) => parseExample(tagValue(tag))),
    sees: tagsNamed(comment, "see").map((tag) => tagValue(tag)),
  }
}

function classFromComment(comment, declaration, sourcePath) {
  const customElementTag = tagsNamed(comment, "customElement")[0]

  return {
    kind: "class",
    name: declaration.name,
    title: declaration.name,
    sourcePath: sourcePath,
    doc: comment.description,
    customElement: customElementTag ? tagValue(customElementTag) : null,
    attributes: tagsNamed(comment, "attr").map((tag) => parseTypedEntry(tagValue(tag))).filter(Boolean),
    properties: tagsNamed(comment, "property").map((tag) => parseTypedEntry(tagValue(tag))).filter(Boolean),
    fires: tagsNamed(comment, "fires").map((tag) => parseFires(tagValue(tag))).filter(Boolean),
    examples: tagsNamed(comment, "example").map((tag) => parseExample(tagValue(tag))),
    sees: tagsNamed(comment, "see").map((tag) => tagValue(tag)),
    members: [],
  }
}

function functionFromComment(comment, declaration, sourcePath) {
  return {
    kind: "function",
    name: declaration.name,
    title: declaration.name,
    sourcePath: sourcePath,
    doc: comment.description,
    customElement: null,
    attributes: [],
    properties: [],
    fires: [],
    params: tagsNamed(comment, "param").map((tag) => parseTypedEntry(tagValue(tag))).filter(Boolean),
    returns: tagsNamed(comment, "return").concat(tagsNamed(comment, "returns")).map((tag) => parseReturn(tagValue(tag)))[0] ?? null,
    examples: tagsNamed(comment, "example").map((tag) => parseExample(tagValue(tag))),
    sees: tagsNamed(comment, "see").map((tag) => tagValue(tag)),
    members: [],
  }
}

// Parse every / ** ... * / comment in a JavaScript file and attach it to the
// declaration that follows. Method comments are attached to the most recently
// documented class in the same file.
function parseJavaScriptFile(filePath) {
  const content = fs.readFileSync(filePath, "utf8")
  const pages = []
  const commentPattern = /\/\*\*([\s\S]*?)\*\//g
  let currentClass = null
  let match

  while ((match = commentPattern.exec(content)) !== null) {
    const comment = parseDocComment(match[1])
    const declaration = declarationAfter(content, match.index + match[0].length)

    if (!declaration) {
      continue
    }

    if (declaration.kind === "class") {
      currentClass = classFromComment(comment, declaration, filePath)
      pages.push(currentClass)
    }
    else if (declaration.kind === "function") {
      pages.push(functionFromComment(comment, declaration, filePath))
      currentClass = null
    }
    else if (currentClass && (declaration.kind === "method" || declaration.kind === "field")) {
      currentClass.members.push(memberFromComment(comment, declaration))
    }
  }

  return pages
}

export function getJsPages(srcDir) {
  const pages = []

  collectJavaScriptFiles(srcDir).forEach((filePath) => {
    pages.push(...parseJavaScriptFile(filePath))
  })

  pages.sort((a, b) => a.name.localeCompare(b.name))
  return pages
}

export function jsPageHref(page) {
  return `/js/${page.name}.html`
}

export function jsOverviewHref() {
  return "/js/index.html"
}

function memberAnchor(member) {
  return member.name.replace(/^#/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
}

function anchorForName(name) {
  return name.replace(/^#/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-")
}

// Build the map used by @see/@link to resolve JavaScript classes and members.
export function buildJsReferences(pages) {
  const references = new Map()

  pages.forEach((page) => {
    if (references.has(page.name)) {
      throw new Error(`${page.sourcePath} defines duplicate JavaScript page "${page.name}"`)
    }

    const members = new Map()
    page.members.forEach((member) => {
      members.set(member.name, `${jsPageHref(page)}#${memberAnchor(member)}`)
    })
    page.attributes.forEach((attribute) => {
      members.set(attribute.name, `${jsPageHref(page)}#${anchorForName(attribute.name)}`)
    })
    page.properties.forEach((property) => {
      members.set(property.name, `${jsPageHref(page)}#${anchorForName(property.name)}`)
    })

    references.set(page.name, {
      title: page.name,
      href: jsPageHref(page),
      members: members,
    })
  })

  return references
}

function isUrl(value) {
  return /^https?:\/\//.test(value)
}

function externalLink(value, label, page) {
  const name = value.replace(/^external:/, "")
  const href = externalReferences[name]

  if (!href) {
    throw new Error(`${page.sourcePath} references unknown external:${name}. Add it to tools/js/external-references.js`)
  }

  return `<a href="${href}">${esc(label || name)}</a>`
}

function jsLink(target, label, context) {
  const [reference, member] = target.split("#")
  const jsReference = context.jsReferences.get(reference)

  if (!jsReference) {
    return null
  }

  const href = member && jsReference.members.has(member)
    ? jsReference.members.get(member)
    : jsReference.href
  const text = label || (member ? `${reference}#${member}` : jsReference.title)

  return `<a href="${href}">${esc(text)}</a>`
}

// Resolve a {@link ...} target. Supports external:<name>, URLs, JavaScript classes,
// JavaScript members, and bare member names on the current page.
function resolveLink(raw, page, context) {
  const [target, label] = raw.split("|").map((part) => part.trim())

  if (isUrl(target)) {
    return `<a href="${target}">${esc(label || target)}</a>`
  }

  if (target.startsWith("external:")) {
    return externalLink(target, label, page)
  }

  if (target.includes("#")) {
    const link = jsLink(target, label, context)
    if (link) {
      return link
    }
  }

  if (page) {
    const member = page.members.find((candidate) => candidate.name === target)
    if (member) {
      return `<a href="#${memberAnchor(member)}">${esc(label || target)}</a>`
    }
  }

  const link = jsLink(target, label, context)
  if (link) {
    return link
  }

  return `<code>${esc(label || target)}</code>`
}

// Turn standalone @see values into links. component/category references use
// the same vocabulary as the CSS docs, so `@see category:notifications` links
// to the notifications component page.
function seeLink(target, page, context) {
  const value = target.trim()

  const linkMatch = value.match(/^\{@link\s+([^}]+)\}$/)
  if (linkMatch) {
    return resolveLink(linkMatch[1], page, context)
  }

  if (isUrl(value)) {
    return `<a href="${value}">${esc(value)}</a>`
  }

  if (value.startsWith("external:")) {
    return externalLink(value, null, page)
  }

  const colon = value.indexOf(":")
  if (colon !== -1) {
    const kind = value.slice(0, colon)
    const name = value.slice(colon + 1)

    if (CSS_REFERENCE_KINDS.includes(kind)) {
      const reference = context.cssReferences?.[kind]?.get(name)
      if (!reference) {
        throw new Error(`${page.sourcePath} references unknown @see:${kind}:${name}`)
      }
      return `<a href="${reference.href}">${esc(reference.title)}</a>`
    }
  }

  const link = jsLink(value, null, context)
  if (link) {
    return link
  }

  throw new Error(`${page.sourcePath} references unknown JavaScript "${value}"`)
}

function seeHtml(sees, page, context) {
  if (!sees || sees.length === 0) {
    return ""
  }

  const links = sees.map((see) => seeLink(see, page, context))
  return `<p class="js-see">See also: ${links.join(", ")}</p>`
}

// Resolve inline references and render Markdown to HTML plus a TOC.
function renderDoc(markdown, page, context) {
  if (!markdown) {
    return {
      html: "",
      toc: [],
    }
  }

  const withLinks = markdown.replace(/\{@link\s+([^}]+)\}/g, (_match, target) => {
    return resolveLink(target.trim(), page, context)
  })
  const withSee = context.resolveInlineSee(withLinks, context.cssReferences, null, page.sourcePath)

  return context.renderMarkdown(withSee)
}

function headingId(text, seen, context) {
  let id = context.slugify(text)

  if (seen[id] == null) {
    seen[id] = 0
  }
  else {
    seen[id] += 1
    id = `${id}-${seen[id]}`
  }

  return id
}

function buildPropertyEntries(properties, page, context) {
  return properties.map((property) => ({
    id: anchorForName(property.name),
    name: property.name,
    type: property.type,
    docHtml: renderDoc(property.doc, page, context).html,
  }))
}

function buildMember(member, page, context) {
  return {
    id: memberAnchor(member),
    signature: member.signature,
    docHtml: renderDoc(member.doc, page, context).html,
    params: member.params.map((param) => ({
      name: param.name,
      type: param.type,
      docHtml: renderDoc(param.doc, page, context).html,
    })),
    returns: member.returns
      ? {
          type: member.returns.type,
          docHtml: renderDoc(member.returns.doc, page, context).html,
        }
      : null,
    seeHtml: seeHtml(member.sees, page, context),
    examples: member.examples.map((example) => ({
      caption: example.caption,
      html: exampleHtml(example),
    })),
  }
}

export function renderJsPage(page, context) {
  const seen = {}
  const renderedDoc = renderDoc(page.doc, page, context)
  renderedDoc.toc.forEach((entry) => {
    seen[entry.id] = 0
  })

  const toc = renderedDoc.toc.slice()
  const model = {
    id: headingId(page.title, seen, context),
    title: page.title,
    customElement: page.customElement,
    docHtml: renderedDoc.html,
    seeHtml: seeHtml(page.sees, page, context),
    examples: page.examples.map((example) => ({
      caption: example.caption,
      html: exampleHtml(example),
    })),
    examplesId: null,
    attributes: buildPropertyEntries(page.attributes, page, context),
    attributesId: null,
    properties: buildPropertyEntries(page.properties.concat(page.members.filter((member) => member.kind === "field")), page, context),
    propertiesId: null,
    params: (page.params ?? []).map((param) => ({
      name: param.name,
      type: param.type,
      docHtml: renderDoc(param.doc, page, context).html,
    })),
    paramsId: null,
    returns: page.returns
      ? {
          type: page.returns.type,
          docHtml: renderDoc(page.returns.doc, page, context).html,
        }
      : null,
    returnsId: null,
    fires: page.fires.map((fire) => ({
      name: fire.name,
      docHtml: renderDoc(fire.doc, page, context).html,
    })),
    firesId: null,
    members: page.members.filter((member) => member.kind === "method").map((member) => buildMember(member, page, context)),
    membersId: null,
  }

  if (model.examples.length > 0) {
    model.examplesId = headingId("Examples", seen, context)
    toc.push({ text: "Examples", id: model.examplesId })
  }
  if (model.attributes.length > 0) {
    model.attributesId = headingId("Attributes", seen, context)
    toc.push({ text: "Attributes", id: model.attributesId })
  }
  if (model.properties.length > 0) {
    model.propertiesId = headingId("Properties", seen, context)
    toc.push({ text: "Properties", id: model.propertiesId })
  }
  if (model.params.length > 0) {
    model.paramsId = headingId("Parameters", seen, context)
    toc.push({ text: "Parameters", id: model.paramsId })
  }
  if (model.returns) {
    model.returnsId = headingId("Returns", seen, context)
    toc.push({ text: "Returns", id: model.returnsId })
  }
  if (model.fires.length > 0) {
    model.firesId = headingId("Events", seen, context)
    toc.push({ text: "Events", id: model.firesId })
  }
  if (model.members.length > 0) {
    model.membersId = headingId("Methods", seen, context)
    toc.push({ text: "Methods", id: model.membersId })
  }

  const html = ejs.render(fs.readFileSync(jsTplPath, "utf8"), model, { filename: jsTplPath })
  return { html: html, toc: toc }
}

function groupPages(pages) {
  return [
    {
      id: "custom-elements",
      title: "Custom Elements",
      pages: pages.filter((page) => page.customElement),
    },
    {
      id: "classes",
      title: "Classes",
      pages: pages.filter((page) => page.kind === "class" && !page.customElement),
    },
    {
      id: "functions",
      title: "Functions",
      pages: pages.filter((page) => page.kind === "function"),
    },
  ].filter((group) => group.pages.length > 0)
}

export function renderJsOverview(pages, context, overview) {
  const groups = groupPages(pages)
  const seen = {}
  const introMarkdown = context.resolveInlineSee(overview.introMarkdown, context.cssReferences, null, overview.sourcePath)
  const renderedIntro = context.renderMarkdown(introMarkdown)
  renderedIntro.toc.forEach((entry) => {
    seen[entry.id] = 0
  })
  const toc = renderedIntro.toc.slice()

  const model = {
    id: headingId(overview.title, seen, context),
    title: overview.title,
    overviewDocHtml: renderedIntro.html,
    groups: groups.map((group) => {
      const id = headingId(group.title, seen, context)
      toc.push({ text: group.title, id: id })
      return {
        id: id,
        title: group.title,
        pages: group.pages.map((page) => ({
          title: page.title,
          href: jsPageHref(page),
        })),
      }
    }),
  }

  const html = ejs.render(fs.readFileSync(jsOverviewTplPath, "utf8"), model, { filename: jsOverviewTplPath })
  return { html: html, toc: toc }
}

export function buildJsNav(pages) {
  const groups = groupPages(pages)
  const sections = [
    {
      heading: "JS",
      links: [
        { text: "Overview", href: jsOverviewHref() },
      ],
    },
  ]

  groups.forEach((group) => {
    sections.push({
      heading: group.title,
      links: group.pages.map((page) => ({
        text: page.title,
        href: jsPageHref(page),
      })),
    })
  })

  return { sections: sections }
}
