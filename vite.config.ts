import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

/** En desarrollo, a /api lo atienden las mismas funciones que corren en Vercel. */
const api = (env: Record<string, string>): Plugin => ({
  name: 'api',
  configureServer(server) {
    Object.assign(process.env, env);
    server.middlewares.use(async (req, res, next) => {
      const name = /^\/api\/([a-z]+)$/.exec(req.url ?? '')?.[1];
      if (!name || req.method !== 'POST') return next();
      try {
        const { POST } = await server.ssrLoadModule(`/api/${name}.js`);
        const body = Buffer.concat(await req.toArray());
        const answer: Response = await POST(new Request(`http://${req.headers.host}${req.url}`, { method: 'POST', headers: req.headers as HeadersInit, body }));
        res.writeHead(answer.status, Object.fromEntries(answer.headers));
        for await (const part of answer.body as any) res.write(part);
        res.end();
      } catch (e) {
        next(e);
      }
    });
  },
});

export default defineConfig(({ mode }) => {
    const env = loadEnv(mode, '.', '');
    return {
      server: {
        port: 3000,
        host: '0.0.0.0',
      },
      plugins: [react(), api(env)],
      resolve: {
        alias: {
          '@': path.resolve(__dirname, '.'),
        }
      }
    };
});
