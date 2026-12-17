import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react()],
    define: { __HAS_LOGIN_BACKGROUND__: JSON.stringify(existsSync(resolve(process.cwd(), 'public', 'login-bg.jpg'))) },
    server: { proxy: { '/api': { target: env.VITE_API_HOST || 'https://hiring-dev.internal.kloudspot.com', changeOrigin: true } } },
  };
});
