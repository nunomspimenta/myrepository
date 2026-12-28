import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { extname } from 'node:path';
import { createHub, AppError } from './hub.js';
import { createAuth } from './auth.js';
import { createBudget } from './budget.js';
import { hubRoutes, budgetRoutes, checkAccess } from './routes.js';

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml' };
const HEADERS = {
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const COOKIE = 'hub_session';

export function createApp(db, options = {}) {
  const hub = createHub(db, options);
  const auth = createAuth(db, hub);
  const secure = options.secureCookie ? '; Secure' : '';

  // Os ficheiros públicos são lidos no arranque: só estes nomes podem ser servidos
  const dir = new URL('../public/', import.meta.url);
  const files = new Map(readdirSync(dir).map((f) => [`/${f}`, { body: readFileSync(new URL(f, dir)), type: MIME[extname(f)] ?? 'application/octet-stream' }]));
  files.set('/', files.get('/index.html'));

  const cookie = (value, age) => ({ 'Set-Cookie': `${COOKIE}=${value}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${age}${secure}` });
  const withInvite = (id) => ({ id, invite: auth.createInvite(id) });

  const routes = [
    ['POST', '/api/login', 'public', async ({ body }) => ({ headers: cookie(await auth.login(body.email, body.password), auth.maxAge) })],
    ['POST', '/api/invite/info', 'public', ({ body }) => auth.inviteInfo(body.token)],
    ['POST', '/api/invite/accept', 'public', async ({ body }) => ({ headers: cookie(await auth.acceptInvite(body.token, body.password), auth.maxAge) })],
    ['POST', '/api/logout', 'member', ({ token }) => { auth.logout(token); return { headers: cookie('', 0) }; }],
    ['POST', '/api/admin/people/invite', 'manager', ({ me, body }) => {
      const p = hub.person(Number(body.id));
      if (!hub.isActive(p)) throw new AppError(400, 'Esta pessoa não está ativa no departamento.');
      hub.audit(me, 'Ligação de acesso criada', p.name);
      return withInvite(p.id);
    }],
    ...hubRoutes(hub, withInvite),
    ...budgetRoutes(createBudget(db, hub)),
  ];
  const table = new Map(routes.map(([m, p, access, fn]) => [`${m} ${p}`, { access, fn }]));

  async function readBody(req) {
    if (!/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw new AppError(415, 'Pedido inválido.');
    // Proteção contra pedidos forjados a partir de outros sites
    const { origin, host } = req.headers;
    if (origin && (!URL.canParse(origin) || new URL(origin).host !== host)) throw new AppError(403, 'Pedido recusado.');
    let raw = '';
    req.setEncoding('utf8');
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 100_000) throw new AppError(413, 'Pedido demasiado grande.');
    }
    let body;
    try { body = JSON.parse(raw); } catch { /* tratado abaixo */ }
    if (!body || typeof body !== 'object' || Array.isArray(body)) throw new AppError(400, 'Pedido inválido.');
    return body;
  }

  const sendJson = (res, status, data, headers = {}) => {
    res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
    res.end(JSON.stringify(data));
  };

  return createServer(async (req, res) => {
    try {
      if (!URL.canParse(req.url, 'http://x')) throw new AppError(400, 'Pedido inválido.');
      const url = new URL(req.url, 'http://x');
      if (!url.pathname.startsWith('/api/')) {
        const file = files.get(url.pathname);
        if (!file || !['GET', 'HEAD'].includes(req.method)) throw new AppError(404, 'Página não encontrada.');
        res.writeHead(200, { ...HEADERS, 'Content-Type': file.type, 'Cache-Control': 'no-cache' });
        return res.end(req.method === 'HEAD' ? undefined : file.body);
      }
      const route = table.get(`${req.method} ${url.pathname}`);
      if (!route) throw new AppError(404, 'Não encontrado.');
      const token = (req.headers.cookie ?? '').split(/;\s*/).find((c) => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
      const authorize = () => {
        const me = auth.personFor(token);
        if (route.access !== 'public' && !me) throw new AppError(401, 'Inicie sessão para continuar.');
        if (route.access !== 'public') checkAccess(route.access, me);
        return me;
      };
      authorize();
      const body = req.method === 'POST' ? await readBody(req) : null;
      const result = await route.fn({ me: authorize(), body, query: url.searchParams, token });
      const { headers, ...data } = Array.isArray(result) ? { data: result } : result ?? {};
      sendJson(res, 200, Array.isArray(result) ? result : data, headers);
    } catch (e) {
      if (!(e instanceof AppError)) console.error(e);
      if (res.headersSent) return res.end();
      sendJson(res, e instanceof AppError ? e.status : 500, { error: e instanceof AppError ? e.message : 'Ocorreu um erro. Tente novamente.' });
    }
  });
}
