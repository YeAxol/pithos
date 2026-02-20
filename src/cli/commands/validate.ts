/**
 * pithos validate [--config path]
 * Validates pithos.yaml + all tool/theme YAMLs.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadPithosConfig } from '../../config.js';
import { validateToolYaml, validateThemeYaml } from '../../registry/loader.js';
import { success, error, bold } from '../format.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILT_IN_TOOLS_DIR = path.resolve(__dirname, '..', '..', '..', 'tools');
const BUILT_IN_THEMES_DIR = path.resolve(__dirname, '..', '..', '..', 'themes');

export async function run(args: string[]): Promise<void> {
  let configPath: string | undefined;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--config' && args[i + 1]) configPath = args[++i];
  }

  let hasErrors = false;

  // Validate pithos config
  try {
    const config = loadPithosConfig(configPath);
    success(`pithos.yaml — version ${config.version}, port ${config.port}`);
  } catch (err_) {
    error(`pithos.yaml: ${err_ instanceof Error ? err_.message : String(err_)}`);
    hasErrors = true;
  }

  // Validate tool YAMLs
  const toolDirs = [BUILT_IN_TOOLS_DIR];
  for (const dir of toolDirs) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    console.log(`\n${bold('Tools')} (${dir}):`);
    for (const file of files) {
      const result = validateToolYaml(path.join(dir, file));
      if (result.valid) {
        success(file);
      } else {
        error(`${file}: ${result.error}`);
        hasErrors = true;
      }
    }
  }

  // Validate theme YAMLs
  const themeDirs = [BUILT_IN_THEMES_DIR];
  for (const dir of themeDirs) {
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.yaml') || f.endsWith('.yml'));
    console.log(`\n${bold('Themes')} (${dir}):`);
    for (const file of files) {
      const result = validateThemeYaml(path.join(dir, file));
      if (result.valid) {
        success(file);
      } else {
        error(`${file}: ${result.error}`);
        hasErrors = true;
      }
    }
  }

  console.log();
  if (hasErrors) {
    error('Validation failed');
    process.exit(1);
  } else {
    success('All files valid');
  }
}
