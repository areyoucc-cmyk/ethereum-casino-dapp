import { timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createLab } from './lab.mjs';

const files = {
  '/': ['index.html', 'text/html'],
  '/app.js': ['app.js', 'text/javascript'],
  '/style.css': ['style.css', 'text/css'],
};

function reply(res, code, content, type = 'application/json') {
  res.writeHead(code, {
    'Content-Type': type + '; charset=utf-8',
    'Cache-Control': 'no-store',
    'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(type === 'application/json' ? JSON.stringify(content) : content);
}

async function readRequest(req) {
  if (req.headers['content-type']?.split(';')[0].trim() !== 'application/json') {
    throw new TypeError('Use application/json.');
  }
  const stream = req.iterator({ destroyOnReturn: false });
  let size = 0;
  const chunks = [];
  for await (const chunk of stream) {
    size += chunk.length;
    if (size > 1024) {
      req.resume();
      throw new RangeError('Request is too large.');
    }
    chunks.push(chunk);
  }
  const body = JSON.parse(Buffer.concat(chunks).toString());
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new TypeError('Send a JSON object.');
  }
  return body;
}

export async function start({ platform = 'local', host = '127.0.0.1', port = 8080, drawNumber, password = process.env.LAB5_HTTP_PASSWORD } = {}) {
  const lab = await createLab(platform, drawNumber);
  let queue = Promise.resolve();
  function run(operation) {
    const result = queue.then(operation);
    queue = result.catch(() => {});
    return result;
  }

  const authorization = password ? Buffer.from('Basic ' + Buffer.from('lab:' + password).toString('base64')) : null;
  const server = createServer(async (req, res) => {
    if (authorization) {
      const provided = Buffer.from(req.headers.authorization ?? '');
      if (provided.length !== authorization.length || !timingSafeEqual(provided, authorization)) {
        res.setHeader('WWW-Authenticate', 'Basic realm="Casino Cloud Lab"');
        return reply(res, 401, { error: 'Lab credentials are required.' });
      }
    }
    try {
      const path = new URL(req.url, 'http://localhost').pathname;
      if (req.method === 'GET' && Object.hasOwn(files, path)) {
        const [name, type] = files[path];
        return reply(res, 200, readFileSync(new URL('./public/' + name, import.meta.url)), type);
      }
      if (req.method === 'GET' && (path === '/health' || path === '/api/state')) {
        return reply(res, 200, await run(lab.state));
      }
      if (req.method === 'POST' && (path === '/api/bet' || path === '/api/claim')) {
        const input = await readRequest(req);
        const result = await run(async () => {
          if (path === '/api/claim') {
            return { tx: await lab.claim(input), state: await lab.state() };
          }
          const tx = await lab.placeBet(input);
          let settlementTx = null;
          try {
            settlementTx = await lab.settleIfReady();
          } catch (error) {
            console.error('Settlement will be retried:', error.shortMessage ?? error.message);
          }
          return { tx, settlementTx, state: await lab.state() };
        });
        return reply(res, 200, result);
      }
      reply(res, 404, { error: 'Page or endpoint not found.' });
    } catch (error) {
      if (error.code === 'CALL_EXCEPTION') {
        return reply(res, 422, { error: error.reason ?? error.info?.error?.data?.reason ?? 'Contract rejected the transaction.' });
      }
      if (error instanceof RangeError || error instanceof SyntaxError || error instanceof TypeError) {
        return reply(res, 400, { error: error.message });
      }
      console.error(error);
      reply(res, 500, { error: 'The lab service could not finish the request.' });
    }
  });
  try {
    await new Promise((accept, reject) => {
      server.once('error', reject);
      server.listen(port, host, accept);
    });
  } catch (error) {
    await lab.close();
    throw error;
  }
  const retry = setInterval(() => {
    run(lab.settleIfReady).catch((error) => console.error('Settlement retry:', error.shortMessage ?? error.message));
  }, 5000);
  retry.unref();

  return {
    url: 'http://' + host + ':' + server.address().port,
    async close() {
      clearInterval(retry);
      await new Promise((accept, reject) => server.close((error) => error ? reject(error) : accept()));
      await queue;
      await lab.close();
    },
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const service = await start({
    platform: process.env.PLATFORM ?? 'local',
    host: process.env.HOST ?? '127.0.0.1',
    port: Number(process.env.PORT ?? 8080),
  });
  console.log('Casino lab listening on ' + service.url);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => service.close());
}
