import fs                from "fs"
import path              from "path"
import { fileURLToPath } from "url"
import { Marked }        from "marked"
import ejs               from "ejs"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const siteDir     = path.join(__dirname, "../site")
const ejsDir      = path.join(__dirname, "../ejs")
const cssPath     = path.join(__dirname, "../../dist/blok.css")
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
  const nav = loadNav()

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
