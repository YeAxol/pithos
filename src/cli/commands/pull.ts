/**
 * pithos pull <tool | --theme name | --all>
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { loadPithosConfig } from '../../config.js';
import { loadToolsFromDir, loadThemesFromDir } from '../../registry/loader.js';
import { ToolRegistry } from '../../registry/registry.js';
import { pullImage, imageExists } from '../../docker/puller.js';
import { success, error, warn, bold } from '../format.js';
import type { ToolDefinition } from '../../types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILT_IN_TOOLS_DIR = path.resolve(__dirname, '..', '..', '..', 'tools');
const BUILT_IN_THEMES_DIR = path.resolve(__dirname, '..', '..', '..', 'themes');

export async function run(args: string[]): Promise<void> {
  const config = loadPithosConfig();
  const registry = new ToolRegistry();

  for (const tool of loadToolsFromDir(BUILT_IN_TOOLS_DIR)) registry.registerTool(tool);
  for (const theme of loadThemesFromDir(BUILT_IN_THEMES_DIR)) registry.registerTheme(theme);
  for (const dir of config.tool_dirs) {
    for (const tool of loadToolsFromDir(dir)) registry.registerTool(tool);
  }

  let targets: ToolDefinition[] = [];

  if (args[0] === '--all') {
    targets = registry.listTools();
  } else if (args[0] === '--theme' && args[1]) {
    const theme = registry.getTheme(args[1]);
    if (!theme) {
      error(`Unknown theme: ${args[1]}`);
      process.exit(1);
    }
    targets = theme.tools.map(n => registry.getTool(n)).filter((t): t is ToolDefinition => !!t);
  } else if (args[0]) {
    const tool = registry.getTool(args[0]);
    if (!tool) {
      error(`Unknown tool: ${args[0]}`);
      process.exit(1);
    }
    targets = [tool];
  } else {
    console.log(`Usage: pithos pull <tool | --theme name | --all>`);
    process.exit(1);
  }

  console.log(`\nPulling ${bold(String(targets.length))} image(s)...\n`);

  let pulled = 0;
  let skipped = 0;
  let failed = 0;

  for (const tool of targets) {
    const policy = tool.pull_policy ?? 'if-missing';
    if (policy === 'never') {
      warn(`${tool.name}: pull_policy=never, skipping`);
      skipped++;
      continue;
    }
    if (policy === 'if-missing') {
      const exists = await imageExists(tool.image);
      if (exists) {
        console.log(`  ${tool.name}: already present`);
        skipped++;
        continue;
      }
    }

    const result = await pullImage(tool.image);
    if (result.success) {
      success(`${tool.name} (${tool.image}) — ${result.duration_ms}ms`);
      pulled++;
    } else {
      error(`${tool.name} (${tool.image}): ${result.error}`);
      failed++;
    }
  }

  console.log(`\nDone: ${pulled} pulled, ${skipped} skipped, ${failed} failed\n`);
  if (failed > 0) process.exit(1);
}
