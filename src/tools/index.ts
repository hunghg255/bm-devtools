import type { BuiltinToolName, ToolDefinition } from '../types'
import { consoleTool } from './console'
import { elementsTool } from './elements'
import { networkTool } from './network'
import { storageTool } from './storage'

export const BUILTIN_TOOLS: Record<BuiltinToolName, ToolDefinition<any>> = {
  console: consoleTool,
  elements: elementsTool,
  network: networkTool,
  storage: storageTool,
}

export { consoleTool, elementsTool, networkTool, storageTool }
