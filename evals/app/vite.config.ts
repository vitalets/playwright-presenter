import { defineConfig } from 'vite';
import { todosApi } from './server.ts';

export default defineConfig({ plugins: [todosApi()] });
