/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly REACT_APP_API_BASE_URL: string;
  readonly REACT_APP_API_EMBED_BASE_URL: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
