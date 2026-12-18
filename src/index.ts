import type { ToolDefinition } from './types'

export { createDevtools, getDevtools } from './core/devtools'
export { icon, iconSvg, type IconName } from './core/icons'
export type { Prefs } from './core/prefs'
export type * from './types'

export const version: string = __VERSION__

/** Identity helper that gives custom tools full type inference. */
export function defineTool<Api = unknown>(tool: ToolDefinition<Api>): ToolDefinition<Api> {
  return tool
}
