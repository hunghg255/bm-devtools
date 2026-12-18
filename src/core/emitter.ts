type Handler = (...args: any[]) => void

/** Minimal typed event emitter. `on` returns an unsubscribe function. */
export class Emitter<Events extends { [K in keyof Events]: unknown[] }> {
  #handlers = new Map<keyof Events, Set<Handler>>()

  on<K extends keyof Events>(type: K, handler: (...args: Events[K]) => void): () => void {
    let set = this.#handlers.get(type)
    if (!set) this.#handlers.set(type, (set = new Set()))
    set.add(handler as Handler)
    return () => this.off(type, handler)
  }

  off<K extends keyof Events>(type: K, handler: (...args: Events[K]) => void): void {
    this.#handlers.get(type)?.delete(handler as Handler)
  }

  emit<K extends keyof Events>(type: K, ...args: Events[K]): void {
    // snapshot: handlers may unsubscribe while being called
    for (const handler of Array.from(this.#handlers.get(type) ?? [])) handler(...args)
  }

  removeAll(): void {
    this.#handlers.clear()
  }
}
