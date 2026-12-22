// The app reads import.meta.env (Vite). Vitest provides it at runtime; this types it for tsc.
interface ImportMetaEnv {
  readonly VITE_API_BASE?: string;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}
