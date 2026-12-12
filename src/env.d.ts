/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Comma-separated party names, in party slot order. */
  readonly VITE_PARTY_NAMES?: string;
}

/** The commit the page was built from (vite.config.ts). */
declare const __BUILD__: string;
