/**
 * pithos serve [--port N] [--config path]
 */

import { startServer } from '../../index.js';
import { error } from '../format.js';

export async function run(args: string[]): Promise<void> {
  let port: number | undefined;
  let configPath: string | undefined;

  for (let i = 0; i < args.length; i++) {
    if ((args[i] === '--port' || args[i] === '-p') && args[i + 1]) {
      port = parseInt(args[++i], 10);
      if (isNaN(port)) {
        error('Invalid port number');
        process.exit(1);
      }
    } else if (args[i] === '--config' && args[i + 1]) {
      configPath = args[++i];
    }
  }

  const server = await startServer({ port, configPath });

  process.on('SIGINT', () => {
    server.close(() => process.exit(0));
  });
  process.on('SIGTERM', () => {
    server.close(() => process.exit(0));
  });
}
