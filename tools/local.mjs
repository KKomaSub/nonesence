// Lightweight D1 subset for local development and integration tests on Node 24.
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { createServer } from 'node:http';
import worker from '../dist/_worker.js';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');

export function localDatabase(filename = ':memory:') {
  const sql = new DatabaseSync(filename);
  sql.exec(read('schema.sql'));
  function statement(query, args = []) {
    return {
      bind: (...values) => statement(query, values),
      first: () => query.get(...args) ?? null,
      all: () => ({ results: query.all(...args), success: true, meta: { changes: 0 } }),
      run: () => ({ results: [], success: true, meta: query.run(...args) }),
      execute() { return query.columns().length ? this.all() : this.run(); }
    };
  }
  return {
    prepare: text => statement(sql.prepare(text)),
    batch(queries) {
      sql.exec('BEGIN');
      try {
        const results = queries.map(q => q.execute());
        sql.exec('COMMIT');
        return results;
      } catch (err) {
        sql.exec('ROLLBACK');
        throw err;
      }
    },
    close: () => sql.close()
  };
}

function staticAssets() {
  const types = { '.css': 'text/css', '.html': 'text/html', '.js': 'text/javascript',
    '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
  // Only serve public assets. dist also contains the server-side bank and Pages metadata.
  const root = new URL('../dist/', import.meta.url);
  const files = new Set(readdirSync(root, { recursive: true })
    .filter(name => !name.startsWith('_') && extname(name) in types));
  const common = Object.fromEntries(read('dist/_headers').trim().split(/\r?\n/).slice(1).map(line => {
    const i = line.indexOf(':');
    return [line.slice(0, i).trim(), line.slice(i + 1).trim()];
  }));
  return {
    fetch(request) {
      const file = new URL(request.url).pathname.slice(1) || 'index.html';
      if (!files.has(file)) return new Response('Not found', {status: 404});
      const headers = { ...common, 'Content-Type': types[extname(file)] };
      return new Response(request.method === 'HEAD' ? null : readFileSync(new URL(file, root)), {headers});
    }
  };
}

export function createLocalServer(DB = localDatabase()) {
  const env = { DB, ASSETS: staticAssets() };
  const ctx = { waitUntil(task) { Promise.resolve(task).catch(console.error); } };
  const server = createServer(async (req, res) => {
    try {
      const { method, headers } = req;
      const init = { method, headers };
      if (!['GET', 'HEAD'].includes(method)) {
        init.body = req;
        init.duplex = 'half';
      }
      const request = new Request('http://' + headers.host + req.url, init);
      const response = await worker.fetch(request, env, ctx);
      res.writeHead(response.status, Object.fromEntries(response.headers));
      res.end(new Uint8Array(await response.arrayBuffer()));
    } catch (err) {
      console.error(err);
      if (!res.headersSent) res.writeHead(500);
      res.end();
    }
  });
  server.once('close', () => DB.close());
  return server;
}

if (import.meta.main) {
  const host = '127.0.0.1';
  const server = createLocalServer(localDatabase('dev.sqlite'));
  server.listen(Number(process.env.PORT ?? 8788), host, () => {
    console.log('Local quiz: http://' + host + ':' + server.address().port);
  });
}
