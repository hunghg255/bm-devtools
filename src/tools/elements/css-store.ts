export type StyleMap = Record<string, string>

export interface MatchedRule {
  selector: string
  style: StyleMap
}

function toMap(style: CSSStyleDeclaration): StyleMap {
  const out: StyleMap = {}
  for (let i = 0; i < style.length; i++) {
    const name = style[i]!
    const value = style.getPropertyValue(name)
    if (value === 'initial') continue
    out[name] = value
  }
  return sortStyle(out)
}

/** alphabetical, but `-webkit-*` / vendor properties after the standard ones */
const sortKey = (s: string) => (s.startsWith('-') ? `~${s}` : s)
function sortStyle(style: StyleMap): StyleMap {
  const key = sortKey
  return Object.fromEntries(
    Object.entries(style).sort(([a], [b]) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0)),
  )
}

/** declarations as authored (shorthands kept), parsed from `cssText` */
export function authoredStyle(style: CSSStyleDeclaration): StyleMap {
  const out: StyleMap = {}
  const text = style.cssText
  let depth = 0
  let quote = ''
  let start = 0
  const push = (decl: string) => {
    const i = decl.indexOf(':')
    if (i <= 0) return
    const name = decl.slice(0, i).trim()
    const value = decl.slice(i + 1).trim()
    if (name) out[name] = value
  }
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quote) {
      if (c === quote && text[i - 1] !== '\\') quote = ''
    } else if (c === '"' || c === "'") quote = c
    else if (c === '(') depth++
    else if (c === ')') depth--
    else if (c === ';' && depth === 0) {
      push(text.slice(start, i))
      start = i + 1
    }
  }
  push(text.slice(start))
  return out
}

export function computedStyle(el: Element): StyleMap {
  return toMap(window.getComputedStyle(el))
}

export function inlineStyle(el: HTMLElement): MatchedRule {
  return { selector: 'element.style', style: authoredStyle(el.style) }
}

/** style rules from same-origin stylesheets that match `el` (top-level and inside @media / @supports / @layer) */
export function matchedRules(el: Element): MatchedRule[] {
  const out: MatchedRule[] = []
  const visit = (rules: CSSRuleList) => {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSStyleRule) {
        let matches = false
        try {
          matches = el.matches(rule.selectorText)
        } catch {
          // unsupported selector
        }
        if (matches) out.push({ selector: rule.selectorText, style: authoredStyle(rule.style) })
      } else if ('cssRules' in rule && (rule as CSSGroupingRule).cssRules) {
        if (rule instanceof CSSMediaRule && !window.matchMedia(rule.conditionText).matches) continue
        visit((rule as CSSGroupingRule).cssRules)
      }
    }
  }
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList | null = null
    try {
      rules = sheet.cssRules
    } catch {
      continue // cross-origin stylesheet
    }
    if (rules) visit(rules)
  }
  return out
}

/** keep only computed properties that some matched rule sets (+ display / size) */
export function relevantComputed(computed: StyleMap, rules: MatchedRule[]): StyleMap {
  const keep = new Set(['display', 'width', 'height', 'position', 'box-sizing'])
  const longhands = Object.keys(computed)
  for (const r of rules) {
    for (const k of Object.keys(r.style)) {
      keep.add(k)
      // shorthand (border, margin, font…) ⇒ keep its longhands too
      for (const l of longhands) if (l.startsWith(`${k}-`)) keep.add(l)
    }
  }
  return Object.fromEntries(Object.entries(computed).filter(([k]) => keep.has(k)))
}
