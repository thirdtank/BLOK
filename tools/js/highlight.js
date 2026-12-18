// Tiny, dependency-free, build-time syntax highlighter.
//
// It only understands the couple of languages the docs actually use (CSS, a
// little HTML, and JavaScript) and emits <span class="tok-*"> wrappers that are
// themed in styles.css. Because highlighting happens at build time there is zero runtime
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

// --- JavaScript ----------------------------------------------------------
const JS_KEYWORDS = new Set([
  "as", "async", "await", "break", "case", "catch", "class", "const",
  "continue", "debugger", "default", "delete", "do", "else", "export",
  "extends", "finally", "for", "from", "function", "get", "if", "import",
  "in", "instanceof", "let", "new", "of", "return", "set", "static",
  "switch", "throw", "try", "typeof", "var", "void", "while", "with",
  "yield",
])

const JS_LITERALS = new Set([
  "true", "false", "null", "undefined", "NaN", "Infinity", "this", "super",
])

// `prev` is the last non-whitespace character we emitted. It tells us whether a
// `/` starts a regular expression (operand position) or a division (after a
// value). The heuristic is deliberately small; it only needs to cover the code
// that shows up in the docs.
function regexAllowed(prev) {
  return prev === "" || "([{,;:=!&|?+-*%~^<>".includes(prev)
}

function highlightJs(src) {
  let out = ""
  let i = 0
  const n = src.length
  let prev = ""

  const emit = (cls, text) => {
    out += span(cls, text)
    for (let k = text.length - 1; k >= 0; k--) {
      if (!/\s/.test(text[k])) { prev = text[k]; break }
    }
  }

  while (i < n) {
    const c = src[i]

    // Comments
    if (c === "/" && src[i + 1] === "/") {
      const end = src.indexOf("\n", i)
      const j = end === -1 ? n : end
      emit("comment", src.slice(i, j))
      i = j
      continue
    }
    if (c === "/" && src[i + 1] === "*") {
      const end = src.indexOf("*/", i + 2)
      const j = end === -1 ? n : end + 2
      emit("comment", src.slice(i, j))
      i = j
      continue
    }

    // Strings and template literals
    if (c === '"' || c === "'" || c === "`") {
      let j = i + 1
      while (j < n && src[j] !== c) {
        if (src[j] === "\\") j++
        j++
      }
      j = Math.min(j + 1, n)
      emit("string", src.slice(i, j))
      i = j
      continue
    }

    // Regular expression literals
    if (c === "/" && regexAllowed(prev)) {
      let j = i + 1
      let inClass = false
      while (j < n) {
        const ch = src[j]
        if (ch === "\\") { j += 2; continue }
        if (ch === "[") inClass = true
        else if (ch === "]") inClass = false
        else if (ch === "/" && !inClass) break
        else if (ch === "\n") break
        j++
      }
      if (src[j] === "/") {
        j++
        while (j < n && /[a-z]/i.test(src[j])) j++
        emit("string", src.slice(i, j))
        i = j
        continue
      }
      // Not a regex after all; fall through to punctuation below.
    }

    // Whitespace
    if (/\s/.test(c)) {
      let j = i
      while (j < n && /\s/.test(src[j])) j++
      emit(null, src.slice(i, j))
      i = j
      continue
    }

    // Numbers
    const num = /^(?:0[xX][\da-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*\.?[\d_]*|\.\d[\d_]*)(?:[eE][+-]?\d+)?)n?/.exec(src.slice(i))
    if (num) {
      emit("number", num[0])
      i += num[0].length
      continue
    }

    // Identifiers, keywords and literals
    const ident = /^[A-Za-z_$][\w$]*/.exec(src.slice(i))
    if (ident) {
      const word = ident[0]
      const next = src.slice(i + word.length).match(/^\s*(.)/)
      const nextChar = next ? next[1] : ""

      if (JS_KEYWORDS.has(word)) {
        emit("keyword", word)
      } else if (JS_LITERALS.has(word)) {
        emit("literal", word)
      } else if (prev === ".") {
        emit("property", word)
      } else if (nextChar === "(") {
        emit("function", word)
      } else {
        emit("value", word)
      }

      i += word.length
      continue
    }

    // Everything else is punctuation/operators.
    const punct = /^[{}()\[\];,.:?!<>+\-*/%=&|^~]+/.exec(src.slice(i))
    emit("punct", punct ? punct[0] : c)
    i += punct ? punct[0].length : 1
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
  if (language === "js" || language === "javascript" || language === "mjs" || language === "cjs") {
    return highlightJs(code)
  }

  return esc(code)
}
