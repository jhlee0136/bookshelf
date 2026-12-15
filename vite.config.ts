import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { handle } from './supabase/functions/book/index';

// 개발 서버에서도 /api/book 이 동작하도록 같은 핸들러를 연결 (.env 의 키 사용)
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: './',
    plugins: [
      react(),
      {
        name: 'dev-book-api',
        configureServer(server) {
          server.middlewares.use('/api/book', async (req, res) => {
            const r = await handle(new URL(req.url ?? '', 'http://x').searchParams, env);
            res.statusCode = r.status;
            res.setHeader('content-type', 'application/json; charset=utf-8');
            res.end(await r.text());
          });
        },
      },
    ],
  };
});
