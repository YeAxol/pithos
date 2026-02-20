/**
 * Pithos MCP Server — exposes 5 tools to Hydra agents.
 */

import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { logger } from '../logger.js';
import type { PithosConfig } from '../config.js';
import type { ToolRegistry } from '../registry/registry.js';
import { sanitizeArgs } from '../docker/sanitizer.js';
import { executeTool } from '../docker/executor.js';
import { pullImage, imageExists } from '../docker/puller.js';

export function createMcpServer(config: PithosConfig, registry: ToolRegistry): McpServer {
  const server = new McpServer({
    name: 'pithos',
    version: '1.0.0',
  });

  // ── run_tool ──────────────────────────────────────────────────────────────
  server.tool(
    'run_tool',
    'Run a named tool container and return stdout+stderr',
    {
      tool: z.string().describe('Tool name (e.g. "nmap", "strings")'),
      args: z.array(z.string()).describe('Arguments to pass to the tool'),
      timeout_ms: z.number().optional().describe('Override timeout in ms'),
      input_file: z.string().optional().describe('Base64-encoded file content, mounted at /workspace/input'),
    },
    async ({ tool: toolName, args, timeout_ms, input_file }) => {
      const tool = registry.getTool(toolName);
      if (!tool) {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              status: 'not_found',
              exit_code: null,
              stdout: '',
              stderr: '',
              duration_ms: 0,
              truncated: false,
              error: `Unknown tool: ${toolName}`,
            }),
          }],
        };
      }

      // Arg sanitization
      const blocked = sanitizeArgs(
        args,
        config.security.blocked_arg_patterns,
        tool.blocked_arg_patterns,
      );
      if (blocked) {
        logger.warn({ tool: toolName, reason: blocked }, 'Tool invocation blocked');
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              tool: toolName,
              status: 'blocked',
              exit_code: null,
              stdout: '',
              stderr: '',
              duration_ms: 0,
              truncated: false,
              error: blocked,
            }),
          }],
        };
      }

      // Network mode check
      if (tool.network_mode === 'host' && !config.security.allow_network_host) {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              tool: toolName,
              status: 'blocked',
              exit_code: null,
              stdout: '',
              stderr: '',
              duration_ms: 0,
              truncated: false,
              error: 'host network mode is disabled by security policy',
            }),
          }],
        };
      }

      // Image allowlist check
      if (config.security.allowed_images && !config.security.allowed_images.includes(tool.image)) {
        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              tool: toolName,
              status: 'blocked',
              exit_code: null,
              stdout: '',
              stderr: '',
              duration_ms: 0,
              truncated: false,
              error: `Image ${tool.image} is not in the allowed_images list`,
            }),
          }],
        };
      }

      logger.info({ tool: toolName, args }, 'Running tool');

      const result = await executeTool(tool, args, {
        timeout_ms,
        input_file,
        max_concurrent_runs: config.security.max_concurrent_runs,
        global_blocked_patterns: config.security.blocked_arg_patterns,
      });

      logger.info({ tool: toolName, status: result.status, duration_ms: result.duration_ms }, 'Tool complete');

      return {
        content: [{
          type: 'text',
          text: JSON.stringify(result),
        }],
      };
    },
  );

  // ── list_tools ────────────────────────────────────────────────────────────
  server.tool(
    'list_tools',
    'List available tools, optionally filtered by theme or tags',
    {
      theme: z.string().optional().describe('Filter by theme name'),
      tags: z.array(z.string()).optional().describe('Filter by tags (any match)'),
    },
    async ({ theme, tags }) => {
      const tools = registry.listTools({ theme, tags });
      const result = tools.map(t => ({
        name: t.name,
        description: t.description,
        image: t.image,
        network_mode: t.network_mode,
        tags: t.tags ?? [],
        timeout_ms: t.timeout_ms,
      }));
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }],
      };
    },
  );

  // ── list_themes ───────────────────────────────────────────────────────────
  server.tool(
    'list_themes',
    'List all themes with tool counts',
    {},
    async () => {
      const themes = registry.listThemes().map(t => ({
        name: t.name,
        description: t.description,
        tools: t.tools,
        tool_count: t.tools.length,
      }));
      return {
        content: [{ type: 'text', text: JSON.stringify(themes) }],
      };
    },
  );

  // ── describe_tool ─────────────────────────────────────────────────────────
  server.tool(
    'describe_tool',
    'Get full definition and examples for a named tool',
    {
      tool: z.string().describe('Tool name'),
    },
    async ({ tool: toolName }) => {
      const tool = registry.getTool(toolName);
      if (!tool) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: `Unknown tool: ${toolName}` }) }],
        };
      }
      return {
        content: [{ type: 'text', text: JSON.stringify(tool) }],
      };
    },
  );

  // ── pull_tool ─────────────────────────────────────────────────────────────
  server.tool(
    'pull_tool',
    'Pre-pull a tool\'s Docker image to the host',
    {
      tool: z.string().describe('Tool name'),
    },
    async ({ tool: toolName }) => {
      const tool = registry.getTool(toolName);
      if (!tool) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: `Unknown tool: ${toolName}` }) }],
        };
      }

      const policy = tool.pull_policy ?? 'if-missing';
      if (policy === 'never') {
        return {
          content: [{ type: 'text', text: JSON.stringify({ image: tool.image, skipped: true, reason: 'pull_policy is never' }) }],
        };
      }
      if (policy === 'if-missing') {
        const exists = await imageExists(tool.image);
        if (exists) {
          return {
            content: [{ type: 'text', text: JSON.stringify({ image: tool.image, skipped: true, reason: 'image already present' }) }],
          };
        }
      }

      const result = await pullImage(tool.image);
      return {
        content: [{ type: 'text', text: JSON.stringify(result) }],
      };
    },
  );

  return server;
}
