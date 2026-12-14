import { defineConfig } from 'vite';
import { authApi } from './server.ts';

export default defineConfig({
  root: 'src',
  plugins: [authApi()],
});
