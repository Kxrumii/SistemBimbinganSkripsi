/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** `false` menyembunyikan daftar akun demo di halaman login (default tampil). */
  readonly VITE_SHOW_DEMO_ACCOUNTS?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
