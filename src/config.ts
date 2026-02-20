/**
 * Pithos Configuration
 *
 * Zod schema + YAML loader. Mirrors hydra-config.ts pattern.
 * Search paths: ./pithos.yaml → ./pithos.yml → defaults
 */

import fs from 'fs';
import path from 'path';
import { parse as parseYamlContent } from 'yaml';
import { z } from 'zod';

// ============================================================================
// Schema
// ============================================================================

export const PithosConfigSchema = z.object({
  version: z.literal('1').default('1'),
  port: z.number().int().min(1).max(65535).default(3420),
  tool_dirs: z.array(z.string()).default(() => []),
  theme_dirs: z.array(z.string()).default(() => []),
  security: z.object({
    allow_network_host: z.boolean().default(true),
    allowed_images: z.array(z.string()).optional(),
    blocked_arg_patterns: z.array(z.string()).default(() => [
      '--privileged',
      '--cap-add',
      '--volume',
      '-v',
    ]),
    max_concurrent_runs: z.number().int().min(1).default(5),
  }).default(() => ({})),
});

export type PithosConfig = z.infer<typeof PithosConfigSchema>;

// ============================================================================
// Loader
// ============================================================================

export function loadPithosConfig(configPath?: string): PithosConfig {
  const searchPaths = configPath
    ? [configPath]
    : [
        path.join(process.cwd(), 'pithos.yaml'),
        path.join(process.cwd(), 'pithos.yml'),
      ];

  let configContent: string | null = null;

  for (const searchPath of searchPaths) {
    if (fs.existsSync(searchPath)) {
      configContent = fs.readFileSync(searchPath, 'utf-8');
      break;
    }
  }

  if (!configContent) {
    return PithosConfigSchema.parse({});
  }

  const rawConfig: unknown = parseYamlContent(configContent);
  return PithosConfigSchema.parse(rawConfig);
}
