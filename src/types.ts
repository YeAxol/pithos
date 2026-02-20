export interface ToolDefinition {
  name: string;
  description: string;
  image: string;
  entrypoint?: string;
  network_mode: 'none' | 'bridge' | 'host';
  timeout_ms: number;
  max_output_bytes: number;
  blocked_arg_patterns?: string[];
  allowed_arg_patterns?: string[];
  examples?: { description: string; args: string[] }[];
  tags?: string[];
  pull_policy?: 'always' | 'if-missing' | 'never';
}

export interface ThemeDefinition {
  name: string;
  description: string;
  tools: string[];
}

export interface ToolRunResult {
  tool: string;
  status: 'success' | 'error' | 'timeout' | 'not_found' | 'blocked';
  exit_code: number | null;
  stdout: string;
  stderr: string;
  duration_ms: number;
  truncated: boolean;
  error?: string;
}

export interface PithosConfig {
  version: '1';
  port: number;
  tool_dirs: string[];
  theme_dirs: string[];
  security: {
    allow_network_host: boolean;
    allowed_images?: string[];
    blocked_arg_patterns: string[];
    max_concurrent_runs: number;
  };
}
