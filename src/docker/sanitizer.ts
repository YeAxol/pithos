/**
 * Arg sanitization — two layers:
 * 1. Global denylist from pithos.yaml
 * 2. Per-tool denylist from tool YAML
 *
 * Returns a rejection reason string if blocked, null if clean.
 */

// Shell metacharacters that could enable injection even in spawn() args
const SHELL_METACHAR_RE = /[;&|`]|\$\(|&&|\|\||\.\.[\\/]/;

/**
 * Check args against global blocked patterns and per-tool patterns.
 * @returns rejection reason, or null if all args are clean
 */
export function sanitizeArgs(
  args: string[],
  globalBlockedPatterns: string[],
  toolBlockedPatterns?: string[],
): string | null {
  const allPatterns = [
    ...globalBlockedPatterns,
    ...(toolBlockedPatterns ?? []),
  ];

  for (const arg of args) {
    // Shell metacharacter check
    if (SHELL_METACHAR_RE.test(arg)) {
      return `Argument contains shell metacharacter or path traversal: ${JSON.stringify(arg)}`;
    }

    // Global + per-tool denylist
    for (const pattern of allPatterns) {
      let re: RegExp;
      try {
        re = new RegExp(pattern);
      } catch {
        // If the pattern is not valid regex, treat as literal string
        if (arg === pattern || arg.startsWith(pattern)) {
          return `Argument matches blocked pattern ${JSON.stringify(pattern)}: ${JSON.stringify(arg)}`;
        }
        continue;
      }
      if (re.test(arg)) {
        return `Argument matches blocked pattern ${JSON.stringify(pattern)}: ${JSON.stringify(arg)}`;
      }
    }
  }

  return null;
}
