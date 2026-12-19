import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import crypto from 'crypto';
import { createRequire } from 'node:module';
import type { ServerResponse } from 'node:http';

const require = createRequire(import.meta.url);

function apiResponse(res: ServerResponse) {
  return {
    setHeader: res.setHeader.bind(res),
    status(code: number) { res.statusCode = code; return this; },
    json(payload: unknown) {
      res.setHeader('Content-Type', 'application/json');
      res.end(JSON.stringify(payload));
    },
    end: res.end.bind(res),
  };
}

const ALLOWED_FOLDERS = new Set([
  'castello_profiles',
  'castello_company',
  'castello_docs',
  'castello_sites',
  'castello_vehicles',
  'castello_vehicle_reports',
  'castello_receipts',
  'castello_tarefas',
  'castello_justifications',
]);

const ALLOWED_FORMATS = 'jpg,jpeg,png,webp,pdf';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [
      react(),
      {
        name: 'api-mail-dev',
        configureServer(server) {
          const mailEnv = { ...env, ...process.env };
          // Use the same Supabase project as the browser during local testing.
          mailEnv.SUPABASE_URL = mailEnv.VITE_SUPABASE_URL;
          mailEnv.SUPABASE_ANON_KEY = mailEnv.VITE_SUPABASE_PUBLISHABLE_KEY || mailEnv.VITE_SUPABASE_ANON_KEY;
          const routes = [
            { path: '/api/invite-member', handler: 'inviteMember', file: './server/invite-member.cjs', limit: 8192,
              error: 'Pedido de convite inválido.', dependencies: ['./server/invitation-email.cjs'] },
            { path: '/api/support-request', handler: 'sendSupportRequest', file: './server/support-request.cjs', limit: 32768,
              error: 'Pedido de suporte inválido.', dependencies: [] },
          ];
          for (const route of routes) {
            const handlerPath = require.resolve(route.file);
            const dependencies = route.dependencies.map(file => require.resolve(file));
            server.middlewares.use(route.path, async (req, res, next) => {
              const response = apiResponse(res);
              let body;
              try {
                if (req.method === 'POST') {
                  req.setEncoding('utf8');
                  let raw = '';
                  for await (const chunk of req) {
                    raw += chunk;
                    if (raw.length > route.limit) {
                      response.status(413).json({ error: route.error });
                      return;
                    }
                  }
                  body = JSON.parse(raw);
                }
              } catch {
                response.status(400).json({ error: route.error });
                return;
              }
              try {
                // Node caches these CommonJS files outside Vite's module graph.
                for (const file of [handlerPath, ...dependencies]) delete require.cache[file];
                await require(handlerPath)[route.handler]({ method: req.method, headers: req.headers, body }, response, mailEnv);
              } catch (error) {
                next(error);
              }
            });
          }
        },
      },
      {
        name: 'api-sign-cloudinary-dev',
        configureServer(server) {
          const { signCloudinary } = require('../api/sign-cloudinary.js');
          const avatarEnv = { ...env, ...process.env };
          avatarEnv.SUPABASE_URL = avatarEnv.VITE_SUPABASE_URL;
          avatarEnv.SUPABASE_ANON_KEY = avatarEnv.VITE_SUPABASE_PUBLISHABLE_KEY || avatarEnv.VITE_SUPABASE_ANON_KEY;
          server.middlewares.use('/api/sign-cloudinary', (req, res, next) => {
            const requestedFolder = new URL(req.url || '', 'http://localhost').searchParams.get('folder')?.trim();
            if (requestedFolder === 'castello_personal_avatar') {
              const query = { folder: requestedFolder };
              void signCloudinary({ method: req.method, headers: req.headers, query }, apiResponse(res), avatarEnv).catch(next);
              return;
            }
            const secret = process.env.CLOUDINARY_API_SECRET || env.CLOUDINARY_API_SECRET;
            const apiKey = process.env.CLOUDINARY_API_KEY || env.CLOUDINARY_API_KEY;
            const cloudName = process.env.CLOUDINARY_CLOUD_NAME || env.CLOUDINARY_CLOUD_NAME;

            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Cache-Control', 'no-store');

            if (!secret || !apiKey || !cloudName) {
              res.statusCode = 500;
              res.end(
                JSON.stringify({
                  error:
                    'Configure CLOUDINARY_API_SECRET, CLOUDINARY_API_KEY e CLOUDINARY_CLOUD_NAME no .env local.',
                })
              );
              return;
            }

            const authHeader = req.headers.authorization || '';
            if (!authHeader.startsWith('Bearer ') || authHeader.length < 27) {
              res.statusCode = 401;
              res.end(JSON.stringify({ error: 'Autenticação obrigatória.' }));
              return;
            }

            const url = new URL(req.url || '', 'http://localhost');
            const folder = (url.searchParams.get('folder') || 'castello_profiles').trim();
            if (!ALLOWED_FOLDERS.has(folder)) {
              res.statusCode = 400;
              res.end(JSON.stringify({ error: 'Pasta de destino inválida.' }));
              return;
            }

            const timestamp = Math.floor(Date.now() / 1000);
            const paramsToSign = `allowed_formats=${ALLOWED_FORMATS}&folder=${folder}&timestamp=${timestamp}`;
            const signature = crypto
              .createHash('sha1')
              .update(paramsToSign + secret)
              .digest('hex');

            res.end(
              JSON.stringify({
                signature,
                timestamp,
                api_key: apiKey,
                cloud_name: cloudName,
                folder,
                allowed_formats: ALLOWED_FORMATS,
              })
            );
          });

          server.middlewares.use('/api/turnstile-verify', (req, res) => {
            res.setHeader('Content-Type', 'application/json');
            res.setHeader('Cache-Control', 'no-store');

            if (req.method === 'OPTIONS') {
              res.statusCode = 204;
              res.end();
              return;
            }
            if (req.method !== 'POST') {
              res.statusCode = 405;
              res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
              return;
            }

            const secret = (process.env.TURNSTILE_SECRET || env.TURNSTILE_SECRET || '').trim();
            if (!secret) {
              res.statusCode = 500;
              res.end(
                JSON.stringify({
                  ok: false,
                  error: 'O login local precisa de TURNSTILE_SECRET em web/.env.local. Configure a chave do widget Turnstile e reinicie o Vite.',
                })
              );
              return;
            }

            let rawBody = '';
            req.on('data', (chunk) => {
              rawBody += chunk;
            });
            req.on('end', async () => {
              try {
                const parsed = rawBody ? JSON.parse(rawBody) : {};
                const token =
                  typeof parsed['cf-turnstile-response'] === 'string'
                    ? parsed['cf-turnstile-response'].trim()
                    : typeof parsed.token === 'string'
                    ? parsed.token.trim()
                    : '';
                const expectedAction =
                  typeof parsed.action === 'string' ? parsed.action.trim() : '';
                const allowedActions = new Set(['login', 'signup', 'password_reset']);

                if (
                  !token ||
                  token.length > 2048 ||
                  !allowedActions.has(expectedAction)
                ) {
                  res.statusCode = 403;
                  res.end(
                    JSON.stringify({
                      ok: false,
                      error: 'Verificação de segurança inválida ou ausente.',
                    })
                  );
                  return;
                }

                const configuredHostnames = (
                  process.env.TURNSTILE_HOSTNAMES ||
                  env.TURNSTILE_HOSTNAMES ||
                  'localhost,127.0.0.1,app.erpcastle.com,www.erpcastle.com,erpcastle.com,castello-ponto.vercel.app'
                )
                  .split(',')
                  .map((h: string) => h.trim().toLowerCase())
                  .filter(Boolean);
                const expectedHostnames = new Set(configuredHostnames);

                const r = await fetch(
                  'https://challenges.cloudflare.com/turnstile/v0/siteverify',
                  {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                    signal: AbortSignal.timeout(10_000),
                    body: new URLSearchParams({
                      secret,
                      response: token,
                    }),
                  }
                );
                if (!r.ok) {
                  throw new Error(`siteverify ${r.status}`);
                }
                const result: any = await r.json();
                const hostname =
                  typeof result?.hostname === 'string'
                    ? result.hostname.trim().toLowerCase()
                    : '';

                if (
                  !result?.success ||
                  result.action !== expectedAction ||
                  !expectedHostnames.has(hostname)
                ) {
                  res.statusCode = 403;
                  res.end(
                    JSON.stringify({
                      ok: false,
                      error: 'A verificação de segurança expirou ou falhou. Tente novamente.',
                    })
                  );
                  return;
                }

                res.statusCode = 200;
                res.end(
                  JSON.stringify({
                    ok: true,
                    action: result.action,
                    hostname,
                  })
                );
              } catch {
                res.statusCode = 403;
                res.end(
                  JSON.stringify({
                    ok: false,
                    error: 'Não foi possível validar a verificação de segurança.',
                  })
                );
              }
            });
          });
        },
      },
    ],
    server: {
      port: 5173,
    },
    build: {
      rollupOptions: {
        output: {
          manualChunks: {
            'vendor-react': ['react', 'react-dom'],
            'vendor-supabase': ['@supabase/supabase-js'],
            'vendor-lucide': ['lucide-react'],
            'vendor-zod': ['zod'],
          },
        },
      },
      chunkSizeWarningLimit: 600,
    },
  };
});
