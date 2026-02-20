/**
 * Docker container executor.
 * Uses child_process.spawn (NOT exec) to prevent shell injection.
 */

import { spawn } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { logger } from '../logger.js';
import type { ToolDefinition, ToolRunResult } from '../types.js';

// ============================================================================
// Concurrency semaphore
// ============================================================================

let activeRuns = 0;

export function getActiveRuns(): number {
  return activeRuns;
}

// ============================================================================
// Executor
// ============================================================================

export interface ExecuteOptions {
  timeout_ms?: number;
  input_file?: string;       // base64-encoded bytes to mount at /workspace/input
  max_concurrent_runs: number;
  global_blocked_patterns: string[];
}

export async function executeTool(
  tool: ToolDefinition,
  args: string[],
  opts: ExecuteOptions,
): Promise<ToolRunResult> {
  const startTime = Date.now();

  // Concurrency check
  if (activeRuns >= opts.max_concurrent_runs) {
    return {
      tool: tool.name,
      status: 'error',
      exit_code: null,
      stdout: '',
      stderr: '',
      duration_ms: 0,
      truncated: false,
      error: `Too many concurrent runs (max ${opts.max_concurrent_runs})`,
    };
  }

  activeRuns++;
  let tmpDir: string | null = null;

  try {
    const timeout = opts.timeout_ms ?? tool.timeout_ms;
    const maxBytes = tool.max_output_bytes;

    // Build docker run args
    const dockerArgs: string[] = [
      'run', '--rm',
      '--network', tool.network_mode,
      '--memory', '512m',
      '--cpus', '1.0',
      '--pids-limit', '128',
      '--cap-drop', 'ALL',
      '--security-opt', 'no-new-privileges:true',
      '--read-only',
      '--tmpfs', '/tmp',
    ];

    // Optional input file mount
    if (opts.input_file) {
      tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pithos-'));
      const inputPath = path.join(tmpDir, 'input');
      fs.writeFileSync(inputPath, Buffer.from(opts.input_file, 'base64'));
      dockerArgs.push('--volume', `${inputPath}:/workspace/input:ro`);
    }

    // Optional entrypoint override
    if (tool.entrypoint) {
      dockerArgs.push('--entrypoint', tool.entrypoint);
    }

    // Image + tool args
    dockerArgs.push(tool.image, ...args);

    logger.debug({ tool: tool.name, dockerArgs }, 'Spawning docker container');

    return await new Promise<ToolRunResult>((resolve) => {
      const child = spawn('docker', dockerArgs, { stdio: ['ignore', 'pipe', 'pipe'] });

      let stdoutBuf = '';
      let stderrBuf = '';
      let totalBytes = 0;
      let truncated = false;
      let timedOut = false;

      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, timeout);

      child.stdout.on('data', (chunk: Buffer) => {
        if (totalBytes < maxBytes) {
          const remaining = maxBytes - totalBytes;
          const slice = chunk.slice(0, remaining).toString('utf8');
          stdoutBuf += slice;
          totalBytes += chunk.length;
          if (totalBytes >= maxBytes) {
            truncated = true;
          }
        }
      });

      child.stderr.on('data', (chunk: Buffer) => {
        stderrBuf += chunk.toString('utf8').slice(0, 65536 - stderrBuf.length);
      });

      child.on('close', (code) => {
        clearTimeout(timer);
        const duration_ms = Date.now() - startTime;

        if (timedOut) {
          resolve({
            tool: tool.name,
            status: 'timeout',
            exit_code: null,
            stdout: stdoutBuf,
            stderr: stderrBuf,
            duration_ms,
            truncated,
            error: `Container timed out after ${timeout}ms`,
          });
          return;
        }

        resolve({
          tool: tool.name,
          status: code === 0 ? 'success' : 'error',
          exit_code: code,
          stdout: stdoutBuf,
          stderr: stderrBuf,
          duration_ms,
          truncated,
        });
      });

      child.on('error', (err) => {
        clearTimeout(timer);
        resolve({
          tool: tool.name,
          status: 'error',
          exit_code: null,
          stdout: '',
          stderr: '',
          duration_ms: Date.now() - startTime,
          truncated: false,
          error: err.message,
        });
      });
    });
  } finally {
    activeRuns--;
    if (tmpDir) {
      try { fs.rmSync(tmpDir, { recursive: true, force: true }); } catch { /* ignore */ }
    }
  }
}
