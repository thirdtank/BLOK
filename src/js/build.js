const fs = require("fs")
const path = require("path")
const postcss = require("postcss")
const postcssImport = require("postcss-import")

async function build() {
  const inputPath = path.join(__dirname, "../css/index.css")
  const outputPath = path.join(__dirname, "../../dist/blok.css")

  try {
    console.log(`Reading CSS from: ${inputPath}`)
    const css = fs.readFileSync(inputPath, "utf8")

    const result = await postcss([postcssImport]).process(css, { from: inputPath, to: outputPath })

    // Ensure dist directory exists
    const distDir = path.dirname(outputPath)
    if (!fs.existsSync(distDir)) {
      fs.mkdirSync(distDir, { recursive: true })
    }

    fs.writeFileSync(outputPath, result.css)
    console.log(`Successfully built CSS to: ${outputPath}`)
  } catch (error) {
    console.error("Error building CSS:", error)
    process.exit(1)
  }
}

build()
