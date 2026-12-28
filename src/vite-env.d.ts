/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Both are set only in production builds; without them nothing is measured (src/measure/analytics.ts). */
  readonly VITE_POSTHOG_KEY?:string;
  readonly VITE_POSTHOG_HOST?:string;
}
