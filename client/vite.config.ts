import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ command, mode }) => {
  // `.env` root hanya dibutuhkan untuk proxy dev server. Saat build file itu tidak dibaca,
  // karena `loadEnv` meneruskan `NODE_ENV=development` di dalamnya ke build sehingga
  // bundle lokal memakai React development (Docker dan CI tidak terdampak: `.env` tidak ada di sana).
  const env = command === 'serve' ? loadEnv(mode, '..', '') : {};
  const apiPort = env.API_PORT || '3000';
  const proxyTarget = `http://127.0.0.1:${apiPort}`;

  return {
    plugins: [react(), tailwindcss()],
    server: {
      host: '127.0.0.1',
      port: 5173,
      proxy: {
        '/api': {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
