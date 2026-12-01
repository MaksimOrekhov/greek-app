import MarkdownIt from 'markdown-it'

export type TheoryMarkdownSection = 'article' | 'summary' | 'explanation'
export interface TheoryHeading {
  id: string
  level: 2 | 3
  text: string
}

const parser = new MarkdownIt({ html: false, linkify: false, typographer: false })
type Token = ReturnType<typeof parser.parse>[number]

function inlineText(token: Token | undefined) {
  return token?.children?.map(child => {
    if (child.type === 'softbreak' || child.type === 'hardbreak') return ' '
    return child.content
  }).join('') ?? token?.content ?? ''
}

export function theoryMarkdownText(source: string) {
  const tokens = parser.parse(source, {})
  const headings: string[] = []
  const text: string[] = []
  tokens.forEach((token, index) => {
    if (token.type === 'inline') text.push(inlineText(token))
    if (token.type === 'heading_open') headings.push(inlineText(tokens[index + 1]))
  })
  return { headings, text }
}

parser.renderer.rules.text = (tokens, index) => {
  const content = tokens[index].content
  const escaped = parser.utils.escapeHtml(content)
  if (/\p{Script=Greek}/u.test(content) && !/[\p{Script=Cyrillic}\p{Script=Latin}]/u.test(content)) {
    return `<span lang="el">${escaped}</span>`
  }
  return escaped
}
parser.renderer.rules.table_open = (tokens, index) => {
  let columns = 0
  for (let cursor = index + 1; cursor < tokens.length && tokens[cursor].type !== 'thead_close'; cursor++) {
    if (tokens[cursor].type === 'th_open') columns++
  }
  return '<div class="theory-table"><p class="table-scroll-hint" aria-hidden="true">Таблицу можно прокрутить по горизонтали</p>'
    + `<div class="table-wrap"><table data-columns="${columns}">\n`
}
parser.renderer.rules.table_close = () => '</table></div></div>\n'
parser.renderer.rules.th_open = (tokens, index, options, _env, renderer) => {
  tokens[index].attrSet('scope', 'col')
  return renderer.renderToken(tokens, index, options)
}
parser.renderer.rules.td_open = (tokens, index, options, _env, renderer) => {
  const word = inlineText(tokens[index + 1])
  if (/^(Именительный|Родительный|Винительный|Звательный)(?=$|[,\s])/u.test(word)) {
    tokens[index].attrSet('data-case-label', '')
  }
  return renderer.renderToken(tokens, index, options)
}

export function parseTheoryMarkdown(source: string, section: TheoryMarkdownSection = 'article') {
  const env = {}
  const tokens = parser.parse(source, env)
  const usedIds = new Map<string, number>()
  const headings: TheoryHeading[] = []
  tokens.forEach((token, index) => {
    if (token.type !== 'heading_open') return
    const inline = tokens[index + 1]
    const slug = (inline?.content ?? '').toLocaleLowerCase('ru').trim()
      .replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '') || 'section'
    const baseId = `${section}-${slug}`
    const occurrence = (usedIds.get(baseId) ?? 0) + 1
    usedIds.set(baseId, occurrence)
    const id = occurrence === 1 ? baseId : `${baseId}-${occurrence}`
    token.attrSet('id', id)
    token.attrSet('tabindex', '-1')
    token.attrSet('data-ui-focus', '')
    if (token.tag === 'h2' || token.tag === 'h3') {
      headings.push({ id, level: token.tag === 'h2' ? 2 : 3, text: inlineText(inline) })
    }
  })
  return { html: parser.renderer.render(tokens, parser.options, env), headings }
}

export function renderTheoryMarkdown(source: string, section: TheoryMarkdownSection = 'article'): string {
  return parseTheoryMarkdown(source, section).html
}
