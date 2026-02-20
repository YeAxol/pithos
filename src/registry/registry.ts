/**
 * In-memory ToolRegistry: indexes tools and themes, supports lookup and filtering.
 */

import type { ToolDefinition, ThemeDefinition } from '../types.js';

export class ToolRegistry {
  private tools: Map<string, ToolDefinition> = new Map();
  private themes: Map<string, ThemeDefinition> = new Map();

  registerTool(tool: ToolDefinition): void {
    this.tools.set(tool.name, tool);
  }

  registerTheme(theme: ThemeDefinition): void {
    this.themes.set(theme.name, theme);
  }

  getTool(name: string): ToolDefinition | undefined {
    return this.tools.get(name);
  }

  getTheme(name: string): ThemeDefinition | undefined {
    return this.themes.get(name);
  }

  listTools(options?: { theme?: string; tags?: string[] }): ToolDefinition[] {
    let result = Array.from(this.tools.values());

    if (options?.theme) {
      const theme = this.themes.get(options.theme);
      if (!theme) return [];
      result = result.filter(t => theme.tools.includes(t.name));
    }

    if (options?.tags && options.tags.length > 0) {
      result = result.filter(t =>
        options.tags!.some(tag => t.tags?.includes(tag))
      );
    }

    return result.sort((a, b) => a.name.localeCompare(b.name));
  }

  listThemes(): ThemeDefinition[] {
    return Array.from(this.themes.values()).sort((a, b) => a.name.localeCompare(b.name));
  }

  get toolCount(): number {
    return this.tools.size;
  }

  get themeCount(): number {
    return this.themes.size;
  }
}
