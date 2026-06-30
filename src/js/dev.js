import fs                from "fs"
import path              from "path"
import http             from "http"
import { fileURLToPath } from "url"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

const siteDir = path.join(__dirname, "../../blok.brutrb.com")
const port = 8088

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
})
