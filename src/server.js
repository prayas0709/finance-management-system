const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const { open } = require('./db'); const f = require('./finance'); const { seed } = require('./seed');
const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };
const curMonth = () => new Date().toISOString().slice(0, 7);

function createServer(db) {
  const send = (res, code, body, type = 'application/json') => { res.writeHead(code, { 'Content-Type': type + '; charset=utf-8' }); res.end(type === 'application/json' ? JSON.stringify(body) : body); };
  const readBody = req => new Promise((ok, no) => { let s = ''; req.on('data', c => s += c); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}); } catch { no(new f.FinanceError('Invalid JSON')); } }); });
  return http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x'), p = u.pathname, q = u.searchParams, month = q.get('month') || curMonth();
    try {
      if (req.method === 'GET') {
        if (p === '/api/summary') return send(res, 200, f.summary(db, month));
        if (p === '/api/budgets') return send(res, 200, f.budgetStatus(db, month));
        if (p === '/api/insights') return send(res, 200, f.insights(db, month));
        if (p === '/api/categories') return send(res, 200, db.prepare('SELECT * FROM categories ORDER BY kind DESC, name').all());
        if (p === '/api/transactions') return send(res, 200, f.listTransactions(db, { month: q.get('month') || undefined, categoryId: q.get('categoryId'), q: q.get('q') }));
        if (p === '/api/export/transactions.csv') return send(res, 200, f.toCsv(f.listTransactions(db, { limit: 100000 })), 'text/csv');
        const file = path.join(PUBLIC, p === '/' ? 'index.html' : p);
        if (file.startsWith(PUBLIC) && fs.existsSync(file) && fs.statSync(file).isFile()) return send(res, 200, fs.readFileSync(file), TYPES[path.extname(file)] || 'text/plain');
        return send(res, 404, { error: 'Not found' });
      }
      if (req.method === 'POST') {
        const b = await readBody(req);
        if (p === '/api/transactions') return send(res, 201, { id: f.addTransaction(db, b) });
        if (p === '/api/budgets') { f.setBudget(db, b); return send(res, 201, { ok: true }); }
      }
      if (req.method === 'DELETE') { const m = p.match(/^\/api\/transactions\/(\d+)$/); if (m) { f.deleteTransaction(db, +m[1]); return send(res, 200, { ok: true }); } }
      send(res, 404, { error: 'Not found' });
    } catch (e) { send(res, e.status || 500, { error: e.message }); }
  });
}
if (require.main === module) {
  const db = open(process.env.DB_FILE || 'finance.db'); seed(db);
  createServer(db).listen(process.env.PORT || 3000, () => console.log(`Finance dashboard on http://localhost:${process.env.PORT || 3000}`));
}
module.exports = { createServer };
