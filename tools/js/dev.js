import fs from "fs"
import path from "path"
import http from "http"
import { spawn } from "child_process"
import { fileURLToPath } from "url"
import chokidar from "chokidar"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const siteDir = path.join(__dirname, "../../blok.brutrb.com")
const watchDirs = [
  path.join(__dirname, "../../src"),
  path.join(__dirname, "../../tools"),
  path.join(__dirname, "../../site"),
]
const docsBin = path.join(__dirname, "../../bin/docs")
const port = 8088

let building = false
let rebuildQueued = false
let rebuildTimer = null

const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css":  "text/css; charset=utf-8",
  ".js":   "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg":  "image/svg+xml",
  ".png":  "image/png",
  ".jpg":  "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif":  "image/gif",
  ".webp": "image/webp",
  ".ico":  "image/x-icon",
  ".txt":  "text/plain; charset=utf-8",
}

// Run bin/docs (build + docs generation). Coalesces overlapping requests so a
// burst of file changes results in at most one queued follow-up build.
function build() {
  if (building) {
    rebuildQueued = true
    return
  }

  building = true
  const child = spawn(docsBin, [], { stdio: "inherit" })

  child.on("exit", (code) => {
    building = false
    if (code !== 0) {
      console.error(`Build failed (exit ${code}); waiting for next change...`)
    }
    if (rebuildQueued) {
      rebuildQueued = false
      build()
    }
  })
}

// Debounce filesystem events so a save that touches several files at once only
// triggers a single rebuild.
function scheduleBuild() {
  if (rebuildTimer) {
    clearTimeout(rebuildTimer)
  }
  rebuildTimer = setTimeout(build, 150)
}

function watch() {
  chokidar
    .watch(watchDirs, { ignoreInitial: true })
    .on("all", (event, filePath) => {
      console.log(`Changed: ${path.relative(path.join(__dirname, "../.."), filePath)}`)
      scheduleBuild()
    })
  console.log(`Watching src/, tools/, and site/ for changes`)
}

function contentType(filePath) {
  return CONTENT_TYPES[path.extname(filePath).toLowerCase()] || "application/octet-stream"
}

// Resolve a request URL to a file inside siteDir, guarding against escaping it.
function resolvePath(requestUrl) {
  const decoded = decodeURIComponent(requestUrl.split("?")[0])
  const relative = decoded.replace(/^\/+/, "")
  let resolved = path.join(siteDir, relative)

  if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
    resolved = path.join(resolved, "index.html")
  }

  if (!resolved.startsWith(siteDir)) {
    return null
  }

  return resolved
}

const server = http.createServer((req, res) => {
  const filePath = resolvePath(req.url)

  if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" })
    res.end("Not Found")
    return
  }

  res.writeHead(200, { "Content-Type": contentType(filePath) })
  fs.createReadStream(filePath).pipe(res)
})

server.listen(port, () => {
  console.log(`Serving BLOK docs at http://localhost:${port}`)
  watch()
})
