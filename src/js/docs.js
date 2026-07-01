import fs                from "fs"
import path              from "path"
import { fileURLToPath } from "url"
import { Marked }        from "marked"
import postcss           from "postcss"
import ejs               from "ejs"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const siteDir     = path.join(__dirname, "../site")
const ejsDir      = path.join(__dirname, "../ejs")
const cssPath     = path.join(__dirname, "../../dist/blok.css")
const propsDir    = path.join(__dirname, "../css/base/properties") // Fixed this
const outputDir   = path.join(__dirname, "../../blok.brutrb.com")
const layoutPath  = path.join(ejsDir, "layout.ejs")
const docsTplPath = path.join(ejsDir, "docs.ejs")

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

function parsePageDocFile(filePath) {
  if (!fs.existsSync(filePath)) return ""

  const content = fs.readFileSync(filePath, "utf8")
  const ast = postcss.parse(content, { from: filePath })
  const firstNode = ast.nodes.find((node) => node.type !== "comment" || cleanDoc(node.text) !== "")

  return firstNode?.type === "comment" ? cleanDoc(firstNode.text) : ""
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

function propertiesToMarkdown(pageData) {
  let markdown = `# ${pageData.title}\n\n`

  if (pageData.pageDoc) {
    markdown += `${pageData.pageDoc}\n\n`
  }

  pageData.subsections.forEach((sub, _index, array) => {
    const { data } = sub
    if (!data) return

    const sectionTitle = sub.fileName.
      replace(".css", "").
      split(/-/).map( (word) => capitalize(word) ).
      join(" ")

    if (array.length > 1) {
      markdown += `## ${sectionTitle}\n\n`
    }

    let propertiesDoc = ""
    data.properties.forEach((prop) => {
      const badge = prop.customization ? ` <span class="badge">${prop.customization}</span>` : ""
      propertiesDoc += `### \`${prop.name}\`${badge}\n\n${prop.doc}\n\n\`\`\`css\n${prop.definition}\n\`\`\`\n\n`
    })

    if (data.visibility === "private") {
      markdown += `<details><summary>\n${data.fileDoc}\n</summary>\n\n${propertiesDoc}\n\n</details>`
    }
    else {
      markdown += `${data.fileDoc}\n\n${propertiesDoc}`
    }
  })

  return markdown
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

  const layout = fs.readFileSync(layoutPath, "utf8")
  const docsTpl = fs.readFileSync(docsTplPath, "utf8")
  let nav = loadNav()

  // Generate Custom Properties pages and update nav
  const propPages = getPropertiesData(propsDir)
  const propLinks = propPages.map((page) => ({
    text: page.title,
    href: `/docs/properties/${page.id}.html`,
  }))

  nav.sections.splice(1, 0, {
    heading: "Custom Properties",
    links: propLinks,
  })

  // Process properties pages as if they were markdown files in siteDir
  propPages.forEach((page) => {
    const relative = `docs/properties/${page.id}.md`
    const outputPath = path.join(outputDir, relative.replace(/\.md$/i, ".html"))
    ensureDir(path.dirname(outputPath))

    const markdown = propertiesToMarkdown(page)
    const rendered = renderMarkdown(markdown)
    const currentPath = urlForOutput(outputPath)
    const data = {
      title: page.title,
      blokCss: blokCssHref,
      stylesCss: stylesCssHref,
      body: rendered.html,
      toc: rendered.toc,
      nav: nav,
      currentPath: currentPath,
    }

    const template = isDocsPage(relative) ? docsTpl : layout
    const html = ejs.render(template, data)

    fs.writeFileSync(outputPath, html)
    console.log(`Rendered ${relative} -> ${path.relative(outputDir, outputPath)}`)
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
