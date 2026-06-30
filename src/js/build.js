import fs                from "fs"
import path              from "path"
import { execSync }      from "child_process"
import { fileURLToPath } from "url"
import postcss           from "postcss"
import postcssImport     from "postcss-import"
import generatePaletteClassesPlugin from "./postcss-plugins/generatePaletteClassesPlugin.js"


const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

function build() {
  const inputPath = path.join(__dirname, "../css/index.css")
  const outputPath = path.join(__dirname, "../../dist/blok.css")

  console.log(`Reading CSS from: ${inputPath}`)
  const css = fs.readFileSync(inputPath, "utf8")

  return postcss([postcssImport, generatePaletteClassesPlugin])
    .process(css, { from: inputPath, to: outputPath })
    .then((result) => {
      // Ensure dist directory exists
      const distDir = path.dirname(outputPath)
      if (!fs.existsSync(distDir)) {
        fs.mkdirSync(distDir, { recursive: true })
      }

      fs.writeFileSync(outputPath, result.css)
      console.log(`Successfully built CSS to: ${outputPath}`)

      console.log(`Linting resulting CSS...`)
      try {
        execSync(`npx stylelint ${outputPath}`, { stdio: 'inherit' })
        console.log(`CSS linting passed!`)
      } catch (error) {
        console.error(`CSS linting failed!`)
        process.exit(1)
      }
    })
    .catch((error) => {
      console.error("Error building CSS:", error)
      process.exit(1)
    })
}

build()
