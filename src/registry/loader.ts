/**
 * Load tool and theme YAML definitions from disk.
 */

import fs from 'fs';
import path from 'path';
import { parse as parseYaml } from 'yaml';
import { z } from 'zod';
import { logger } from '../logger.js';
import type { ToolDefinition, ThemeDefinition } from '../types.js';

// ============================================================================
// Zod schemas for YAML validation
// ============================================================================

const ToolExampleSchema = z.object({
  description: z.string(),
  args: z.array(z.string()),
});

export const ToolDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  image: z.string().min(1),
  entrypoint: z.string().optional(),
  network_mode: z.enum(['none', 'bridge', 'host']),
  timeout_ms: z.number().int().positive().default(60000),
  max_output_bytes: z.number().int().positive().default(1048576),
  blocked_arg_patterns: z.array(z.string()).optional(),
  allowed_arg_patterns: z.array(z.string()).optional(),
  examples: z.array(ToolExampleSchema).optional(),
  tags: z.array(z.string()).optional(),
  pull_policy: z.enum(['always', 'if-missing', 'never']).optional(),
});

export const ThemeDefinitionSchema = z.object({
  name: z.string().min(1),
  description: z.string(),
  tools: z.array(z.string()),
});

// ============================================================================
// Loaders
// ============================================================================

export function loadToolsFromDir(dir: string): ToolDefinition[] {
  const tools: ToolDefinition[] = [];

  if (!fs.existsSync(dir)) {
    logger.debug({ dir }, 'Tool directory does not exist, skipping');
    return tools;
  }

  const files = fs.readdirSync(dir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));

  for (const file of files) {
    const filePath = path.join(dir, file);
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const raw = parseYaml(content);
      const tool = ToolDefinitionSchema.parse(raw);
      tools.push(tool as ToolDefinition);
      logger.debug({ name: tool.name, file }, 'Loaded tool');
    } catch (err) {
      logger.warn({ file: filePath, err }, 'Failed to load tool YAML');
    }
  }

  return tools;
}

export function loadThemesFromDir(dir: string): ThemeDefinition[] {
  const themes: ThemeDefinition[] = [];

  if (!fs.existsSync(dir)) {
    logger.debug({ dir }, 'Theme directory does not exist, skipping');
    return themes;
  }

  const files = fs.readdirSync(dir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));

  for (const file of files) {
    const filePath = path.join(dir, file);
    try {
      const content = fs.readFileSync(filePath, 'utf-8');
      const raw = parseYaml(content);
      const theme = ThemeDefinitionSchema.parse(raw);
      themes.push(theme as ThemeDefinition);
      logger.debug({ name: theme.name, file }, 'Loaded theme');
    } catch (err) {
      logger.warn({ file: filePath, err }, 'Failed to load theme YAML');
    }
  }

  return themes;
}

export function validateToolYaml(filePath: string): { valid: boolean; error?: string } {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const raw = parseYaml(content);
    ToolDefinitionSchema.parse(raw);
    return { valid: true };
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function validateThemeYaml(filePath: string): { valid: boolean; error?: string } {
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    const raw = parseYaml(content);
    ThemeDefinitionSchema.parse(raw);
    return { valid: true };
  } catch (err) {
    return { valid: false, error: err instanceof Error ? err.message : String(err) };
  }
}
