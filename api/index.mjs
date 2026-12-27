// Vercel Functions kirish nuqtasi: barcha /api/* so'rovlari shu yerga tushadi.
import { createHandler } from '../server/index.mjs';
import { openDbFromEnv } from '../server/db.mjs';

let handlerPromise = null;

function getHandler() {
  if (!handlerPromise) {
    handlerPromise = openDbFromEnv()
      .then((db) => createHandler({ db, distDir: '/tmp/qazna-no-static' }))
      .catch((e) => {
        handlerPromise = null;
        throw e;
      });
  }
  return handlerPromise;
}

export default async function api(req, res) {
  try {
    const handler = await getHandler();
    return await handler(req, res);
  } catch (e) {
    console.error('[vercel-api]', e);
    if (!res.headersSent) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Server xatosi.' }));
    }
  }
}
