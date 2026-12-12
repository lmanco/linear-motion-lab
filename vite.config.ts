import { execSync } from 'node:child_process';
import { defineConfig } from 'vite';

/** The commit this build is from (iterate feedback records it), or "dev" outside git. */
function commit(): string {
  try {
    return execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
  } catch {
    return 'dev';
  }
}

// Relative base so the build works at any GitHub Pages path.
export default defineConfig({
  base: './',
  define: { __BUILD__: JSON.stringify(commit()) },
});
