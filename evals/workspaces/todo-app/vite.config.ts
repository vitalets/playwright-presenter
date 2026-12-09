import { defineConfig } from 'vite';
import { todosApi } from './server.ts';

export default defineConfig({
  root: 'src',
  plugins: [todosApi()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: { input: ['index.html', 'about.html'] },
  },
});
