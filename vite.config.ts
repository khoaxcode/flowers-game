import { defineConfig, type Plugin } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const referenceRoot = path.resolve(__dirname, 'reference');
const goldenRoot = path.resolve(__dirname, 'public', 'golden');

const MIME_MAP: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
};

function attachReferenceMiddleware(
  middlewares: {
    use: (
      handler: (
        req: { url?: string },
        res: {
          statusCode: number;
          setHeader: (name: string, value: string) => void;
          end: (chunk?: unknown) => void;
        },
        next: () => void,
      ) => void,
    ) => void;
  },
): void {
  middlewares.use((req, res, next) => {
    const rawUrl = req.url ?? '';
    const urlPath = rawUrl.split('?')[0];

    if (urlPath === '/compare' || urlPath === '/compare/') {
      req.url = '/compare.html';
      next();
      return;
    }

    if (urlPath === '/golden' || urlPath === '/golden/') {
      req.url = '/golden.html';
      next();
      return;
    }

    if (urlPath.startsWith('/reference/')) {
      let decoded: string;
      try {
        decoded = decodeURIComponent(urlPath.slice('/reference/'.length));
      } catch {
        res.statusCode = 400;
        res.end('Bad Request');
        return;
      }

      if (decoded.includes('..') || decoded.includes('\0')) {
        res.statusCode = 403;
        res.end('Forbidden');
        return;
      }

      const resolved = path.resolve(referenceRoot, decoded);
      if (!resolved.startsWith(referenceRoot + path.sep)) {
        res.statusCode = 403;
        res.end('Forbidden');
        return;
      }

      fs.stat(resolved, (err, stats) => {
        if (err || !stats.isFile()) {
          res.statusCode = 404;
          res.end('Not Found');
          return;
        }
        const ext = path.extname(resolved).toLowerCase();
        res.setHeader('Content-Type', MIME_MAP[ext] ?? 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        const stream = fs.createReadStream(resolved);
        stream.on('error', () => {
          if (!res.statusCode || res.statusCode < 400) {
            res.statusCode = 500;
          }
          res.end('Read Error');
        });
        stream.pipe(res as unknown as NodeJS.WritableStream);
      });
      return;
    }

    next();
  });
}

function serveReferenceFrames(): Plugin {
  return {
    name: 'serve-reference-frames',
    configureServer(server) {
      attachReferenceMiddleware(server.middlewares);

      // Dev-only endpoint to persist /golden baseline screenshots + manifest into public/golden/
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url ?? '').split('?')[0];
        if (urlPath !== '/api/golden/save' || req.method !== 'POST') {
          next();
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
              shots?: Array<{ id: string; dataUrl: string }>;
              manifest?: unknown;
            };
            const shotsDir = path.join(goldenRoot, 'shots');
            fs.mkdirSync(shotsDir, { recursive: true });
            const saved: string[] = [];
            if (Array.isArray(body.shots)) {
              for (const shot of body.shots) {
                if (!/^[a-z_]+$/.test(shot.id)) continue;
                const match = /^data:image\/png;base64,(.+)$/.exec(shot.dataUrl ?? '');
                if (!match) continue;
                const filePath = path.join(shotsDir, `${shot.id}.png`);
                fs.writeFileSync(filePath, Buffer.from(match[1], 'base64'));
                saved.push(shot.id);
              }
            }
            if (body.manifest !== undefined) {
              fs.writeFileSync(
                path.join(goldenRoot, 'golden-manifest.json'),
                JSON.stringify(body.manifest, null, 2),
                'utf8',
              );
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: true, saved }));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: String(err) }));
          }
        });
      });

      // Dev-only endpoint to persist 30 fps live title sequence frames + analysis JSON
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url ?? '').split('?')[0];
        if (urlPath !== '/api/sequence/save' || req.method !== 'POST') {
          next();
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
              clear?: boolean;
              frames?: Array<{ index: number; dataUrl: string }>;
              analysis?: unknown;
            };
            const liveDir = path.join(referenceRoot, 'frames', 'live_loading30');
            fs.mkdirSync(liveDir, { recursive: true });
            if (body.clear) {
              for (const name of fs.readdirSync(liveDir)) {
                if (name.endsWith('.png')) fs.unlinkSync(path.join(liveDir, name));
              }
            }
            let savedCount = 0;
            if (Array.isArray(body.frames)) {
              for (const f of body.frames) {
                if (!Number.isInteger(f.index) || f.index < 1 || f.index > 9999) continue;
                const match = /^data:image\/png;base64,(.+)$/.exec(f.dataUrl ?? '');
                if (!match) continue;
                const fname = `frame_${String(f.index).padStart(4, '0')}.png`;
                fs.writeFileSync(path.join(liveDir, fname), Buffer.from(match[1], 'base64'));
                savedCount++;
              }
            }
            if (body.analysis !== undefined) {
              fs.writeFileSync(
                path.join(referenceRoot, 'live_loading_30fps_analysis.json'),
                JSON.stringify(body.analysis, null, 2),
                'utf8',
              );
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: true, savedCount }));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: String(err) }));
          }
        });
      });

      // Dev-only endpoint to persist Phase 2B 30 fps FLOW transition clips + timing analysis JSON
      server.middlewares.use((req, res, next) => {
        const urlPath = (req.url ?? '').split('?')[0];
        if (urlPath !== '/api/flow/save' || req.method !== 'POST') {
          next();
          return;
        }
        const chunks: Buffer[] = [];
        req.on('data', (chunk: Buffer) => chunks.push(chunk));
        req.on('end', () => {
          try {
            const body = JSON.parse(Buffer.concat(chunks).toString('utf8')) as {
              clip?: string;
              clear?: boolean;
              frames?: Array<{ index: number; dataUrl: string }>;
              analysis?: unknown;
            };
            let savedCount = 0;
            if (body.clip && /^[a-z0-9_]+$/.test(body.clip)) {
              const clipDir = path.join(referenceRoot, 'frames', 'flow30', body.clip);
              fs.mkdirSync(clipDir, { recursive: true });
              if (body.clear) {
                for (const name of fs.readdirSync(clipDir)) {
                  if (name.endsWith('.png')) fs.unlinkSync(path.join(clipDir, name));
                }
              }
              if (Array.isArray(body.frames)) {
                for (const f of body.frames) {
                  if (!Number.isInteger(f.index) || f.index < 1 || f.index > 9999) continue;
                  const match = /^data:image\/png;base64,(.+)$/.exec(f.dataUrl ?? '');
                  if (!match) continue;
                  const fname = `frame_${String(f.index).padStart(4, '0')}.png`;
                  fs.writeFileSync(path.join(clipDir, fname), Buffer.from(match[1], 'base64'));
                  savedCount++;
                }
              }
            }
            if (body.analysis !== undefined) {
              fs.writeFileSync(
                path.join(referenceRoot, 'flow_30fps_analysis.json'),
                JSON.stringify(body.analysis, null, 2),
                'utf8',
              );
            }
            res.statusCode = 200;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: true, savedCount }));
          } catch (err) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            res.end(JSON.stringify({ ok: false, error: String(err) }));
          }
        });
      });
    },
    configurePreviewServer(server) {
      attachReferenceMiddleware(server.middlewares);
    },
  };
}

export default defineConfig({
  plugins: [serveReferenceFrames()],
  build: {
    rollupOptions: {
      input: {
        main: path.resolve(__dirname, 'index.html'),
        compare: path.resolve(__dirname, 'compare.html'),
        golden: path.resolve(__dirname, 'golden.html'),
      },
    },
  },
});
