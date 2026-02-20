/**
 * pithos list [theme] [--json]
 */

import path from 'path';
import { fileURLToPath } from 'url';
import { loadPithosConfig } from '../../config.js';
import { loadToolsFromDir, loadThemesFromDir } from '../../registry/loader.js';
import { ToolRegistry } from '../../registry/registry.js';
import { bold, dim, cyan, table } from '../format.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILT_IN_TOOLS_DIR = path.resolve(__dirname, '..', '..', '..', 'tools');
const BUILT_IN_THEMES_DIR = path.resolve(__dirname, '..', '..', '..', 'themes');

export async function run(args: string[]): Promise<void> {
  let themeName: string | undefined;
  let jsonOutput = false;

  for (const arg of args) {
    if (arg === '--json') jsonOutput = true;
    else if (!arg.startsWith('-')) themeName = arg;
  }

  const config = loadPithosConfig();
  const registry = new ToolRegistry();

  for (const tool of loadToolsFromDir(BUILT_IN_TOOLS_DIR)) registry.registerTool(tool);
  for (const theme of loadThemesFromDir(BUILT_IN_THEMES_DIR)) registry.registerTheme(theme);
  for (const dir of config.tool_dirs) {
    for (const tool of loadToolsFromDir(dir)) registry.registerTool(tool);
  }
  for (const dir of config.theme_dirs) {
    for (const theme of loadThemesFromDir(dir)) registry.registerTheme(theme);
  }

  const tools = registry.listTools({ theme: themeName });

  if (jsonOutput) {
    console.log(JSON.stringify(tools, null, 2));
    return;
  }

  const header = themeName
    ? `${bold('pithos')} tools in theme ${cyan(themeName)} (${tools.length})`
    : `${bold('pithos')} tools (${tools.length} total)`;
  console.log('\n' + header + '\n');

  if (tools.length === 0) {
    console.log(dim('  No tools found'));
    return;
  }

  table(
    ['NAME', 'DESCRIPTION', 'IMAGE', 'NETWORK', 'TAGS'],
    tools.map(t => [
      t.name,
      t.description.slice(0, 50),
      t.image,
      t.network_mode,
      (t.tags ?? []).join(', '),
    ]),
  );
  console.log();
}
