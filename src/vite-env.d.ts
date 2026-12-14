/// <reference types="vite/client" />
interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  readonly VITE_API_MODE?: "mock" | "api";
}
interface ImportMetaEnv {
  readonly VITE_POS_KOSU?: string;
  readonly VITE_POS_KOBO?: string;
  readonly VITE_PRINT_POR_SUCURSAL?: string;
}
