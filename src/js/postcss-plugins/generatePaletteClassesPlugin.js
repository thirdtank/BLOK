import postcss from "postcss"

// Generates utility classes from color custom properties in the palette.
//
// For each custom property whose name ends in a palette shade (e.g.
// --gray-50, --blue-500) three classes are created in the blok-utilities
// layer:
//
//   .<color>     { color: var(--<color>) }
//   .bg-<color>  { background-color: var(--<color>) }
//   .bc-<color>  { border-color: var(--<color>) }
//
// Properties like --gray-base, --gray-light, --gray-dark-neutral are
// ignored since their names do not end in a palette shade, as are unrelated
// numeric properties such as --sp-1, --fs-0 or --size-3.

const SHADE_PROPERTY = /^--[a-z]+-(?:50|100|200|300|400|500|600|700|800|900|950)$/

const generatePaletteClassesPlugin = () => {
  return {
    postcssPlugin: "generate-palette-classes",
    OnceExit(root) {
      const names = []

      root.walkDecls((decl) => {
        if (SHADE_PROPERTY.test(decl.prop) && !names.includes(decl.prop)) {
          names.push(decl.prop)
        }
      })

      if (names.length === 0) {
        return
      }

      const layer = postcss.atRule({ name: "layer", params: "blok-utilities" })

      names.forEach((prop) => {
        const name = prop.replace(/^--/, "")
        const value = `var(${prop})`

        layer.append(postcss.rule({ selector: `.${name}` }).append({ prop: "color", value: value }))
        layer.append(postcss.rule({ selector: `.bg-${name}` }).append({ prop: "background-color", value: value }))
        layer.append(postcss.rule({ selector: `.bc-${name}` }).append({ prop: "border-color", value: value }))
      })

      root.append(layer)
    },
  }
}

generatePaletteClassesPlugin.postcss = true

export default generatePaletteClassesPlugin
