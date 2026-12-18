import type { NetworkRequest } from '../../types'

type Listener = (req: NetworkRequest) => void

const listeners = new Set<Listener>()
let restore: (() => void) | undefined
let seq = 0

const TEXTUAL = /^(text\/|application\/(json|xml|javascript|x-www-form-urlencoded|.*\+json|.*\+xml))/i

const emit = (r: NetworkRequest) => {
  for (const l of listeners) l(r)
}

function headersToObject(h: HeadersInit | Headers | undefined | null): Record<string, string> {
  if (!h) return {}
  if (h instanceof Headers) return Object.fromEntries(h.entries())
  if (Array.isArray(h)) return Object.fromEntries(h)
  return { ...(h as Record<string, string>) }
}

function bodyToString(body: unknown): string | undefined {
  if (body === null || body === undefined) return undefined
  if (typeof body === 'string') return body
  if (body instanceof URLSearchParams) return body.toString()
  if (body instanceof FormData) {
    return [...body.entries()]
      .map(([k, v]) => `${k}=${typeof v === 'string' ? v : `[File ${(v as File).name}]`}`)
      .join('&')
  }
  if (body instanceof Blob) return `[Blob ${body.size} bytes]`
  if (body instanceof ArrayBuffer || ArrayBuffer.isView(body)) return `[Binary ${body.byteLength} bytes]`
  return String(body)
}

function parseRawHeaders(raw: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of raw.trim().split(/[\r\n]+/)) {
    const i = line.indexOf(':')
    if (i > 0) out[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim()
  }
  return out
}

const byteLength = (s: string) => new Blob([s]).size

function fileName(url: string): string {
  try {
    const u = new URL(url)
    const last = u.pathname.replace(/\/+$/, '').split('/').pop()
    return (last || u.host) + u.search
  } catch {
    return url
  }
}

function start(method: string, url: string, headers: Record<string, string>, body?: string): NetworkRequest {
  let abs = url
  try {
    abs = new URL(url, location.href).href
  } catch {
    // keep as is
  }
  const r: NetworkRequest = {
    id: String(++seq),
    url: abs,
    name: fileName(abs),
    method: method.toUpperCase(),
    status: 'pending',
    type: '',
    subType: '',
    size: 0,
    startTime: performance.now(),
    time: 0,
    failed: false,
    done: false,
    requestHeaders: headers,
    responseHeaders: {},
    requestBody: body,
    responseBody: '',
  }
  emit(r)
  return r
}

function responded(r: NetworkRequest, status: number, headers: Record<string, string>) {
  r.status = status
  r.failed = status === 0 || status >= 400
  r.responseHeaders = headers
  const ct = (headers['content-type'] ?? '').split(';')[0]!.trim()
  const [type = '', subType = ''] = ct.split('/')
  r.type = type
  r.subType = subType
  emit(r)
}

function finish(r: NetworkRequest, body: string, size?: number, failed?: boolean) {
  r.time = performance.now() - r.startTime
  r.responseBody = body
  r.size = size ?? (Number(r.responseHeaders['content-length']) || byteLength(body))
  r.done = true
  if (failed) {
    r.failed = true
    if (r.status === 'pending') r.status = 0
  }
  emit(r)
}

function install(): () => void {
  const origFetch = window.fetch
  const proto = XMLHttpRequest.prototype
  const { open, send, setRequestHeader } = proto
  const meta = new WeakMap<XMLHttpRequest, { method: string; url: string; headers: Record<string, string> }>()

  if (origFetch) {
    window.fetch = function (this: unknown, input: RequestInfo | URL, init?: RequestInit) {
      const isReq = typeof Request !== 'undefined' && input instanceof Request
      const url = isReq ? input.url : input instanceof URL ? input.href : String(input)
      const r = start(
        init?.method ?? (isReq ? input.method : 'GET'),
        url,
        headersToObject(init?.headers ?? (isReq ? input.headers : undefined)),
        bodyToString(init?.body),
      )
      return origFetch.call(this as typeof window, input, init).then(
        (res) => {
          responded(r, res.status, headersToObject(res.headers))
          if (TEXTUAL.test(res.headers.get('content-type') ?? '')) {
            res
              .clone()
              .text()
              .then(
                (t) => finish(r, t),
                () => finish(r, ''),
              )
          } else finish(r, '')
          return res
        },
        (err: unknown) => {
          finish(r, String(err), 0, true)
          throw err
        },
      )
    } as typeof fetch
  }

  proto.open = function (this: XMLHttpRequest, method: string, url: string | URL, ...rest: unknown[]) {
    meta.set(this, { method, url: String(url), headers: {} })
    return (open as (...a: unknown[]) => void).call(this, method, url, ...rest)
  } as typeof proto.open
  proto.setRequestHeader = function (this: XMLHttpRequest, name: string, value: string) {
    const m = meta.get(this)
    if (m) m.headers[name] = value
    return setRequestHeader.call(this, name, value)
  }
  proto.send = function (this: XMLHttpRequest, body?: Document | XMLHttpRequestBodyInit | null) {
    const m = meta.get(this)
    if (m) {
      const r = start(m.method, m.url, m.headers, bodyToString(body))
      this.addEventListener('readystatechange', () => {
        if (this.readyState === 2) responded(r, this.status, parseRawHeaders(this.getAllResponseHeaders()))
      })
      this.addEventListener('loadend', () => {
        if (r.status === 'pending' || r.status !== this.status) {
          responded(r, this.status, parseRawHeaders(this.getAllResponseHeaders()))
        }
        let text = ''
        try {
          if (this.responseType === '' || this.responseType === 'text') text = this.responseText
          else if (this.responseType === 'json') text = JSON.stringify(this.response)
        } catch {
          text = ''
        }
        finish(r, text, undefined, this.status === 0)
      })
    }
    return send.call(this, body)
  }

  return () => {
    if (origFetch) window.fetch = origFetch
    proto.open = open
    proto.send = send
    proto.setRequestHeader = setRequestHeader
  }
}

/** Observe fetch / XMLHttpRequest. Patches are installed on first subscribe and removed after the last unsubscribe. */
export function interceptNetwork(listener: Listener): () => void {
  listeners.add(listener)
  restore ??= install()
  return () => {
    listeners.delete(listener)
    if (!listeners.size) {
      restore?.()
      restore = undefined
    }
  }
}
