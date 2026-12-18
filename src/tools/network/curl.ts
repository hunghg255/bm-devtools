const IGNORED = new Set(['accept-encoding', 'host', 'method', 'path', 'scheme', 'version'])

function escapeWin(str: string): string {
  const q = /[\r\n]/.test(str) ? '^"' : '"'
  return (
    q +
    str
      .replace(/\\/g, '\\\\')
      .replace(/"/g, '\\"')
      .replace(/[^a-zA-Z0-9\s_\-:=+~'/.',?;()*`&]/g, '^$&')
      .replace(/%(?=[a-zA-Z0-9_])/g, '%^')
      .replace(/\r?\n/g, '^\n\n') +
    q
  )
}

function escapePosix(str: string): string {
  // oxlint-disable-next-line no-control-regex
  const special = /[\0-\x1F\x7F-\x9F!]|'/
  if (!special.test(str)) return `'${str}'`
  return (
    "$'" +
    str
      .replace(/\\/g, '\\\\')
      .replace(/'/g, "\\'")
      .replace(/\n/g, '\\n')
      .replace(/\r/g, '\\r')
      // oxlint-disable-next-line no-control-regex
      .replace(/[\0-\x1F\x7F-\x9F!]/g, (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`) +
    "'"
  )
}

/** Same output as Chrome DevTools' "Copy as cURL (bash / cmd)". */
export function toCurl(
  req: { url: string; method: string; headers: Record<string, string>; body?: string },
  platform: 'posix' | 'win' = /win/i.test(navigator.platform) ? 'win' : 'posix',
): string {
  const esc = platform === 'win' ? escapeWin : escapePosix
  const ignored = new Set(IGNORED)
  const parts = [esc(req.url).replace(/[[{}\]]/g, '\\$&')]
  let inferred = 'GET'
  const data: string[] = []
  if (req.body) {
    data.push(`--data-raw ${esc(req.body)}`)
    ignored.add('content-length')
    inferred = 'POST'
  }
  if (req.method !== inferred) parts.push(`-X ${esc(req.method)}`)
  for (const [rawName, value] of Object.entries(req.headers)) {
    const name = rawName.replace(/^:/, '')
    if (ignored.has(name.toLowerCase())) continue
    parts.push(`-H ${esc(`${name}: ${value}`)}`)
  }
  parts.push(...data, '--compressed')
  const sep = parts.length >= 3 ? (platform === 'win' ? ' ^\n  ' : ' \\\n  ') : ' '
  return `curl ${parts.join(sep)}`
}
