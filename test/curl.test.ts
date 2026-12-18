import { describe, expect, it } from 'vitest'
import { toCurl } from '../src/tools/network/curl'

describe('toCurl', () => {
  it('builds a GET command (posix)', () => {
    expect(
      toCurl(
        { url: 'https://api.test/users?id=1', method: 'GET', headers: { Accept: 'application/json' } },
        'posix',
      ),
    ).toBe("curl 'https://api.test/users?id=1' \\\n  -H 'Accept: application/json' \\\n  --compressed")
  })

  it('infers POST from the body and drops ignored headers', () => {
    const cmd = toCurl(
      {
        url: 'https://api.test/x',
        method: 'POST',
        body: '{"a":1}',
        headers: { host: 'api.test', 'Content-Length': '7' },
      },
      'posix',
    )
    expect(cmd).not.toContain('-X')
    expect(cmd).not.toMatch(/host|Content-Length/i)
    expect(cmd).toContain(`--data-raw '{"a":1}'`)
  })

  it('adds -X for non-inferred methods and escapes quotes', () => {
    const cmd = toCurl(
      { url: 'https://api.test/x', method: 'DELETE', headers: { 'X-Note': "it's" } },
      'posix',
    )
    expect(cmd).toContain("-X 'DELETE'")
    expect(cmd).toContain("-H $'X-Note: it\\'s'")
  })

  it('uses cmd.exe quoting on Windows', () => {
    expect(toCurl({ url: 'https://a.test/', method: 'GET', headers: {} }, 'win')).toBe(
      'curl "https://a.test/" --compressed',
    )
  })
})
