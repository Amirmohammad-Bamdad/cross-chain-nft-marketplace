/// <reference types="vite/client" />

// This tells TypeScript about the 'ethereum' property on the window object
interface Window {
  ethereum?: any;
}

// This section adds the type definitions for Vite's 'import.meta.env'
interface ImportMetaEnv {
  readonly [key: string]: string;
  // Add other env variables here for type-checking and autocompletion
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}