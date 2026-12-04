// External symbols referenced from JSDoc with `external:<name>`.
//
// Keep this map small and web-platform oriented. If a JSDoc comment references
// an external symbol that isn't here, the docs build fails so broken links
// don't ship silently.
const externalReferences = {
  CustomElementRegistry: "https://developer.mozilla.org/en-US/docs/Web/API/CustomElementRegistry",
  ValidityState: "https://developer.mozilla.org/en-US/docs/Web/API/ValidityState",
}

export default externalReferences
