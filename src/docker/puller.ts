/**
 * Docker image pull wrapper.
 */

import { spawn } from 'child_process';
import { logger } from '../logger.js';

export interface PullResult {
  image: string;
  success: boolean;
  error?: string;
  duration_ms: number;
}

export async function pullImage(image: string): Promise<PullResult> {
  const start = Date.now();
  logger.info({ image }, 'Pulling Docker image');

  return new Promise<PullResult>((resolve) => {
    const child = spawn('docker', ['pull', image], { stdio: ['ignore', 'pipe', 'pipe'] });

    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => { stderr += chunk.toString('utf8'); });
    child.stdout.on('data', (chunk: Buffer) => {
      logger.debug({ image }, chunk.toString('utf8').trim());
    });

    child.on('close', (code) => {
      const duration_ms = Date.now() - start;
      if (code === 0) {
        logger.info({ image, duration_ms }, 'Pull complete');
        resolve({ image, success: true, duration_ms });
      } else {
        logger.warn({ image, code, stderr }, 'Pull failed');
        resolve({ image, success: false, error: stderr.trim() || `exit code ${code}`, duration_ms });
      }
    });

    child.on('error', (err) => {
      resolve({ image, success: false, error: err.message, duration_ms: Date.now() - start });
    });
  });
}

export async function imageExists(image: string): Promise<boolean> {
  return new Promise<boolean>((resolve) => {
    const child = spawn('docker', ['image', 'inspect', image, '--format', '{{.Id}}'], {
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    child.on('close', (code) => resolve(code === 0));
    child.on('error', () => resolve(false));
  });
}
