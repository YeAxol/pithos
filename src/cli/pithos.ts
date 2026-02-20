#!/usr/bin/env node
/**
 * pithos — CLI entry point
 *
 * Dispatches to command modules via dynamic import for fast startup.
 */

import { bold, dim, error } from './format.js';

type CommandModule = { run: (args: string[]) => Promise<void> };

// Suppress pino logs for CLI commands
if (!process.env.LOG_LEVEL) {
  process.env.LOG_LEVEL = 'silent';
}

const commands: Record<string, () => Promise<CommandModule>> = {
  serve:    () => import('./commands/serve.js') as Promise<CommandModule>,
  list:     () => import('./commands/list.js') as Promise<CommandModule>,
  pull:     () => import('./commands/pull.js') as Promise<CommandModule>,
  validate: () => import('./commands/validate.js') as Promise<CommandModule>,
};

function printUsage(): void {
  console.log(`\n${bold('pithos')} — Tool-execution registry for Hydra agents\n`);
  console.log('Usage: pithos <command> [options]\n');
  console.log('Commands:');
  console.log(`  ${bold('serve')} [--port N] [--config path]       Start HTTP+MCP server`);
  console.log(`  ${bold('list')} [theme] [--json]                  List tools (optionally filtered)`);
  console.log(`  ${bold('pull')} <tool | --theme name | --all>     Pre-pull Docker images`);
  console.log(`  ${bold('validate')} [--config path]               Validate config + all YAMLs`);
  console.log();
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);

  if (args.length === 0 || args[0] === '--help' || args[0] === '-h') {
    printUsage();
    return;
  }

  const [first, ...rest] = args;

  if (first in commands) {
    const mod = await commands[first]();
    return mod.run(rest);
  }

  error(`Unknown command: ${first}`);
  console.log(dim(`Run "pithos --help" for usage`));
  process.exit(1);
}

main().catch(err => {
  error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
