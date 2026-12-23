import { appendFile, mkdir } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const MAX = 1_500_000;

/** Keeps what the test devices report in `.field/<session>.jsonl`, on this computer only. */
export function fieldServer(): Plugin {
  const handle = (req: IncomingMessage, res: ServerResponse, next: () => void) => {
    if (req.url !== '/__field') return next();
    if (req.method !== 'POST') { res.statusCode = 405; return void res.end(); }
    let size = 0; const parts: Buffer[] = [];
    req.on('data', (b: Buffer) => { size += b.length; if (size > MAX) { res.statusCode = 413; res.end(); req.destroy(); } else parts.push(b); });
    req.on('end', async () => {
      try {
        const { session, rows } = JSON.parse(Buffer.concat(parts).toString()) as { session: string; rows: unknown[] };
        if (!/^[\w-]{6,40}$/.test(session) || !Array.isArray(rows) || rows.length > 500) throw new Error('bad report');
        await mkdir('.field', { recursive: true });
        await appendFile(`.field/${session}.jsonl`, rows.map((r) => JSON.stringify(r) + '\n').join(''));
        res.statusCode = 204;
      } catch { res.statusCode = 400; }
      res.end();
    });
  };
  return { name: 'field-server', configurePreviewServer(server) { server.middlewares.use(handle); } };
}
