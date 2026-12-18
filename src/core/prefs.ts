import { Emitter } from './emitter'

export const STORAGE_PREFIX = 'bm-devtools:'

export function safeStorage(type: 'local' | 'session'): Storage | null {
  try {
    const store = type === 'local' ? window.localStorage : window.sessionStorage
    const probe = `${STORAGE_PREFIX}probe`
    store.setItem(probe, probe)
    store.removeItem(probe)
    return store
  } catch {
    return null
  }
}

/** Persisted preferences: one JSON blob per namespace in localStorage (in-memory when storage is unavailable). */
export class Prefs<T extends Record<string, unknown>> {
  readonly #key: string
  readonly #defaults: T
  #data: T
  #emitter = new Emitter<{ change: [key: keyof T, value: unknown] }>()

  constructor(namespace: string, defaults: T, overrides?: Partial<T>) {
    this.#key = STORAGE_PREFIX + namespace
    this.#defaults = { ...defaults, ...overrides }
    let saved: Partial<T> = {}
    try {
      saved = JSON.parse(safeStorage('local')?.getItem(this.#key) ?? '{}') as Partial<T>
    } catch {
      saved = {}
    }
    this.#data = { ...this.#defaults, ...saved }
  }

  get<K extends keyof T>(key: K): T[K] {
    return this.#data[key]
  }

  set<K extends keyof T>(key: K, value: T[K]): void {
    if (Object.is(this.#data[key], value)) return
    this.#data[key] = value
    try {
      safeStorage('local')?.setItem(this.#key, JSON.stringify(this.#data))
    } catch {
      // quota exceeded — keep in memory
    }
    this.#emitter.emit('change', key, value)
  }

  /** run `cb` whenever `key` changes; returns unsubscribe */
  watch<K extends keyof T>(key: K, cb: (value: T[K]) => void): () => void {
    return this.#emitter.on('change', (k, v) => {
      if (k === key) cb(v as T[K])
    })
  }

  reset(): void {
    for (const key of Object.keys(this.#defaults) as (keyof T)[]) this.set(key, this.#defaults[key])
  }
}

/** remove every persisted bm-devtools preference */
export function clearAllPrefs(): void {
  const store = safeStorage('local')
  if (!store) return
  for (const key of Object.keys(store)) if (key.startsWith(STORAGE_PREFIX)) store.removeItem(key)
}
