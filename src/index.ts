/**
 * Pithos — Bootstrap
 * Load config → build registry → start HTTP server with MCP endpoint
 */

import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { loadPithosConfig } from './config.js';
import { logger } from './logger.js';
import { loadToolsFromDir, loadThemesFromDir } from './registry/loader.js';
import { ToolRegistry } from './registry/registry.js';
import { createMcpServer } from './mcp/tools.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BUILT_IN_TOOLS_DIR = path.resolve(__dirname, '..', 'tools');
const BUILT_IN_THEMES_DIR = path.resolve(__dirname, '..', 'themes');

export async function startServer(options?: { port?: number; configPath?: string }): Promise<http.Server> {
  const config = loadPithosConfig(options?.configPath);
  const port = options?.port ?? config.port;

  logger.info({ port }, 'Starting Pithos');

  // Build registry
  const registry = new ToolRegistry();

  // Load built-in tools + themes
  for (const tool of loadToolsFromDir(BUILT_IN_TOOLS_DIR)) {
    registry.registerTool(tool);
  }
  for (const theme of loadThemesFromDir(BUILT_IN_THEMES_DIR)) {
    registry.registerTheme(theme);
  }

  // Load user-defined tool/theme dirs
  for (const dir of config.tool_dirs) {
    for (const tool of loadToolsFromDir(dir)) {
      registry.registerTool(tool);
    }
  }
  for (const dir of config.theme_dirs) {
    for (const theme of loadThemesFromDir(dir)) {
      registry.registerTheme(theme);
    }
  }

  logger.info(
    { tools: registry.toolCount, themes: registry.themeCount },
    'Registry loaded',
  );

  // Create MCP server
  const mcpServer = createMcpServer(config, registry);

  // Create HTTP server
  const httpServer = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://localhost:${port}`);

    // GET /health
    if (req.method === 'GET' && url.pathname === '/health') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: 'ok',
        tools_loaded: registry.toolCount,
        themes_loaded: registry.themeCount,
      }));
      return;
    }

    // GET /tools
    if (req.method === 'GET' && url.pathname === '/tools') {
      const tools = registry.listTools();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(tools));
      return;
    }

    // GET /themes
    if (req.method === 'GET' && url.pathname === '/themes') {
      const themes = registry.listThemes();
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(themes));
      return;
    }

    // POST /mcp — StreamableHTTP MCP endpoint
    if (req.method === 'POST' && url.pathname === '/mcp') {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      try {
        await mcpServer.connect(transport);
        await transport.handleRequest(req, res);
      } catch (err) {
        logger.error({ err }, 'MCP request error');
        if (!res.headersSent) {
          res.writeHead(500);
          res.end('Internal server error');
        }
      }
      return;
    }

    // GET /mcp — SSE for MCP (StreamableHTTP also handles GET)
    if (req.method === 'GET' && url.pathname === '/mcp') {
      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: undefined,
      });
      try {
        await mcpServer.connect(transport);
        await transport.handleRequest(req, res);
      } catch (err) {
        logger.error({ err }, 'MCP SSE error');
        if (!res.headersSent) {
          res.writeHead(500);
          res.end('Internal server error');
        }
      }
      return;
    }

    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise<void>((resolve, reject) => {
    httpServer.listen(port, () => {
      logger.info({ port }, 'Pithos listening');
      resolve();
    });
    httpServer.on('error', reject);
  });

  return httpServer;
}
