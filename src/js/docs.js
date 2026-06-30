import fs                from "fs"
import path              from "path"
import { fileURLToPath } from "url"
import { marked }        from "marked"
import ejs               from "ejs"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const siteDir    = path.join(__dirname, "../site")
const ejsDir     = path.join(__dirname, "../ejs")
const cssPath    = path.join(__dirname, "../../dist/blok.css")
const outputDir  = path.join(__dirname, "../../blok.brutrb.com")
const layoutPath = path.join(ejsDir, "layout.ejs")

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

// Compute a relative href from a generated HTML file back to blok.css.
function cssHref(outputPath) {
  const fromDir = path.dirname(outputPath)
  const to = path.join(outputDir, "blok.css")
  return "/" + path.relative(fromDir, to)
}

// Derive a title from the markdown source: first H1, else the file name.
function deriveTitle(markdown, sourcePath) {
  const match = markdown.match(/^#\s+(.+)$/m)
  if (match) {
    return match[1].trim()
  }
  return path.basename(sourcePath, path.extname(sourcePath))
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true })
  }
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

  collectFiles(siteDir).forEach((sourcePath) => {
    const relative = path.relative(siteDir, sourcePath)
    const isMarkdown = path.extname(sourcePath).toLowerCase() === ".md"

    if (isMarkdown) {
      const outputPath = path.join(
        outputDir,
        relative.replace(/\.md$/i, ".html")
      )
      ensureDir(path.dirname(outputPath))

      const markdown = fs.readFileSync(sourcePath, "utf8")
      const body = marked.parse(markdown)
      const html = ejs.render(layout, {
        title: deriveTitle(markdown, sourcePath),
        cssPath: cssHref(outputPath),
        body: body,
      })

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
