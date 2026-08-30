import path from "path"
import { fileURLToPath } from "url"
import esbuild from "esbuild"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function build() {
  const inputPath = path.join(__dirname, "../custom-elements/index.js")
  const outputPath = path.join(__dirname, "../../dist/blok.js")

  console.log(`Reading custom elements from: ${inputPath}`)

  return esbuild.build({
    entryPoints: [inputPath],
    outfile: outputPath,
    bundle: true,
    format: "esm",
  })
    .then(() => {
      console.log(`Successfully built custom elements to: ${outputPath}`)
    })
    .catch((error) => {
      console.error("Error building custom elements:", error)
      process.exit(1)
    })
}

build()
