import { defineConfig } from 'vite';
import { todosApi } from './server.ts';

export default defineConfig({
  plugins: [todosApi()],
  build: { rollupOptions: { input: ['index.html', 'about.html'] } },
});
