// Tiny, dependency-free, build-time syntax highlighter.
//
// It only understands the couple of languages the docs actually use (CSS and a
// little HTML) and emits <span class="tok-*"> wrappers that are themed in
// styles.css. Because highlighting happens at build time there is zero runtime
// cost and no client-side JavaScript.

export function esc(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
}

function span(cls, text) {
  return cls ? `<span class="tok-${cls}">${esc(text)}</span>` : esc(text)
}

// --- CSS -----------------------------------------------------------------
// A small state machine: we track whether we're inside a declaration block
// (to tell selectors from declarations) and whether we're past the colon (to
// tell property names from values).
function highlightCss(src) {
  let out = ""
  let i = 0
  const n = src.length
  let inBlock = false
  let afterColon = false

  const emit = (cls, text) => { out += span(cls, text) }

  while (i < n) {
    const c = src[i]

    // Comments
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2)
      const j = end === -1 ? n : end + 2
      emit("comment", src.slice(i, j))
      i = j
      continue
    }

    // Strings
    if (c === '"' || c === "'") {
      let j = i + 1
      while (j < n && src[j] !== c) j++
      j = Math.min(j + 1, n)
      emit("string", src.slice(i, j))
      i = j
      continue
    }

    // Structural punctuation, which also drives the state machine.
    if (c === "{") { inBlock = true; afterColon = false; emit("punct", c); i++; continue }
    if (c === "}") { inBlock = false; afterColon = false; emit("punct", c); i++; continue }
    if (c === ";") { afterColon = false; emit("punct", c); i++; continue }
    if (c === ":") { if (inBlock) afterColon = true; emit("punct", c); i++; continue }
    if (c === "(" || c === ")" || c === ",") { emit("punct", c); i++; continue }

    // Whitespace
    if (/\s/.test(c)) {
      let j = i
      while (j < n && /\s/.test(src[j])) j++
      emit(null, src.slice(i, j))
      i = j
      continue
    }

    // At-rules (@media, @import, …)
    if (c === "@") {
      const m = /^@[A-Za-z-]+/.exec(src.slice(i))
      if (!m) { emit("punct", c); i++; continue }
      emit("atrule", m[0])
      i += m[0].length
      continue
    }

    // A run of "word" characters, classified by where we are.
    const m = /^[^\s{}:;,()'"]+/.exec(src.slice(i))
    if (!m) { emit("punct", c); i++; continue }
    const word = m[0]

    if (!inBlock) {
      emit("selector", word)
    } else if (!afterColon) {
      emit(word.startsWith("--") ? "custom-prop" : "property", word)
    } else if (word.startsWith("--")) {
      emit("custom-prop", word)
    } else if (word.startsWith("#")) {
      emit("number", word)
    } else if (/^-?\.?\d/.test(word)) {
      emit("number", word)
    } else if (src[i + word.length] === "(") {
      emit("function", word)
    } else {
      emit("value", word)
    }

    i += word.length
  }

  return out
}

// --- HTML ----------------------------------------------------------------
function highlightHtml(src) {
  let out = ""
  let i = 0
  const n = src.length

  const emit = (cls, text) => { out += span(cls, text) }

  while (i < n) {
    const c = src[i]

    // Comments
    if (src.startsWith("<!--", i)) {
      const end = src.indexOf("-->", i + 4)
      const j = end === -1 ? n : end + 3
      emit("comment", src.slice(i, j))
      i = j
      continue
    }

    // Tags
    if (c === "<") {
      const gt = src.indexOf(">", i)
      const j = gt === -1 ? n : gt + 1
      const tag = src.slice(i, j)

      // Split the tag into: <(/)name attrs...>
      const head = /^<\/?[A-Za-z][\w-]*/.exec(tag)
      if (head) {
        emit("tag", head[0])
        let rest = tag.slice(head[0].length)
        // Highlight attribute="value" pairs and quote plain attrs.
        const attrRe = /([A-Za-z_:][\w:.-]*)(\s*=\s*)("[^"]*"|'[^']*')?|(\s+)|([^\s]+)/g
        let am
        while ((am = attrRe.exec(rest)) !== null) {
          if (am[1] !== undefined) {
            emit("attr", am[1])
            if (am[2]) emit("punct", am[2])
            if (am[3]) emit("string", am[3])
          } else if (am[4] !== undefined) {
            emit(null, am[4])
          } else {
            emit("punct", am[5])
          }
        }
      } else {
        emit("punct", tag)
      }

      i = j
      continue
    }

    // Text content up to the next tag.
    const lt = src.indexOf("<", i)
    const j = lt === -1 ? n : lt
    emit(null, src.slice(i, j))
    i = j
  }

  return out
}

export function highlight(code, lang) {
  const language = (lang || "").trim().toLowerCase()

  if (language === "css") return highlightCss(code)
  if (language === "html" || language === "xml") return highlightHtml(code)

  return esc(code)
}
