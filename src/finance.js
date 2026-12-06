// Money is stored as integer paise, never floats, so totals always add up exactly.
class FinanceError extends Error { constructor(m, s = 400) { super(m); this.status = s; } }

const toPaise = r => {
  const n = Math.round(Number(r) * 100);
  if (!Number.isFinite(n) || n <= 0) throw new FinanceError('amount must be greater than 0');
  return n;
};
const validDate = d => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || isNaN(Date.parse(d)) || new Date(d).toISOString().slice(0, 10) !== d)
    throw new FinanceError('date must be a real date like 2026-12-31');
  return d;
};
const validMonth = m => { if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m)) throw new FinanceError('month must look like 2026-12'); return m; };
const rupees = p => p / 100;

function addTransaction(db, { date, amount, categoryId, note }) {
  const cat = db.prepare('SELECT id FROM categories WHERE id=?').get(categoryId);
  if (!cat) throw new FinanceError('Unknown category', 404);
  return db.prepare('INSERT INTO transactions(date,amount_paise,category_id,note) VALUES (?,?,?,?)')
    .run(validDate(date), toPaise(amount), categoryId, note || '').lastInsertRowid;
}
function deleteTransaction(db, id) {
  if (db.prepare('DELETE FROM transactions WHERE id=?').run(id).changes === 0) throw new FinanceError('Not found', 404);
}
function listTransactions(db, { month, categoryId, q, limit = 200 } = {}) {
  const where = [], args = [];
  if (month) { where.push("substr(t.date,1,7)=?"); args.push(validMonth(month)); }
  if (categoryId) { where.push('t.category_id=?'); args.push(+categoryId); }
  if (q) { where.push('t.note LIKE ?'); args.push(`%${q}%`); }
  return db.prepare(`SELECT t.id,t.date,t.amount_paise/100.0 amount,t.note,c.name category,c.kind
    FROM transactions t JOIN categories c ON c.id=t.category_id
    ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY t.date DESC, t.id DESC LIMIT ?`).all(...args, limit);
}
function setBudget(db, { categoryId, month, limit }) {
  const c = db.prepare('SELECT kind FROM categories WHERE id=?').get(categoryId);
  if (!c) throw new FinanceError('Unknown category', 404);
  if (c.kind !== 'expense') throw new FinanceError('Budgets apply to expense categories only');
  db.prepare(`INSERT INTO budgets(category_id,month,limit_paise) VALUES (?,?,?)
    ON CONFLICT(category_id,month) DO UPDATE SET limit_paise=excluded.limit_paise`).run(categoryId, validMonth(month), toPaise(limit));
}

// Budget status: ok under 80%, warn 80-100%, over above 100%.
function budgetStatus(db, month) {
  validMonth(month);
  return db.prepare(`SELECT c.id category_id, c.name category, b.limit_paise/100.0 budget,
      COALESCE((SELECT SUM(amount_paise) FROM transactions t WHERE t.category_id=c.id AND substr(t.date,1,7)=b.month),0)/100.0 spent
    FROM budgets b JOIN categories c ON c.id=b.category_id WHERE b.month=? ORDER BY c.name`).all(month)
    .map(r => {
      const pct = Math.round(r.spent / r.budget * 1000) / 10;
      return { ...r, remaining: Math.round((r.budget - r.spent) * 100) / 100, pct, status: pct > 100 ? 'over' : pct >= 80 ? 'warn' : 'ok' };
    });
}

function summary(db, month) {
  validMonth(month);
  const sums = db.prepare(`SELECT c.kind, COALESCE(SUM(t.amount_paise),0) p FROM transactions t
    JOIN categories c ON c.id=t.category_id WHERE substr(t.date,1,7)=? GROUP BY c.kind`).all(month);
  const get = k => rupees((sums.find(s => s.kind === k) || { p: 0 }).p);
  const income = get('income'), expense = get('expense');
  const byCategory = db.prepare(`SELECT c.name category, SUM(t.amount_paise)/100.0 total FROM transactions t
    JOIN categories c ON c.id=t.category_id WHERE c.kind='expense' AND substr(t.date,1,7)=?
    GROUP BY c.id ORDER BY total DESC`).all(month);
  const trend = db.prepare(`SELECT substr(t.date,1,7) month,
      SUM(CASE WHEN c.kind='income' THEN t.amount_paise ELSE 0 END)/100.0 income,
      SUM(CASE WHEN c.kind='expense' THEN t.amount_paise ELSE 0 END)/100.0 expense
    FROM transactions t JOIN categories c ON c.id=t.category_id GROUP BY 1 ORDER BY 1 DESC LIMIT 6`).all().reverse();
  return { month, income, expense, savings: Math.round((income - expense) * 100) / 100,
    savingsRate: income ? Math.round((income - expense) / income * 1000) / 10 : 0, byCategory, trend };
}

// Plain-language insights from the numbers, no AI needed.
function insights(db, month) {
  const out = [], s = summary(db, month);
  const [y, m] = month.split('-').map(Number);
  const prev = `${m === 1 ? y - 1 : y}-${String(m === 1 ? 12 : m - 1).padStart(2, '0')}`;
  const ps = summary(db, prev);
  if (s.income && s.savingsRate < 20) out.push({ level: 'warn', text: `Savings rate is ${s.savingsRate}%, under the 20% rule of thumb.` });
  if (s.income && s.savingsRate >= 20) out.push({ level: 'good', text: `Savings rate is ${s.savingsRate}%. Nice, above the 20% rule of thumb.` });
  for (const b of budgetStatus(db, month)) {
    if (b.status === 'over') out.push({ level: 'bad', text: `${b.category} is over budget by ₹${Math.abs(b.remaining).toLocaleString('en-IN')}.` });
    else if (b.status === 'warn') out.push({ level: 'warn', text: `${b.category} has used ${b.pct}% of its budget.` });
  }
  for (const c of s.byCategory) {
    const p = ps.byCategory.find(x => x.category === c.category);
    if (p && p.total > 0 && c.total > p.total * 1.3 && c.total - p.total > 500)
      out.push({ level: 'warn', text: `${c.category} is up ${Math.round((c.total / p.total - 1) * 100)}% on last month.` });
  }
  return out;
}

function toCsv(rows) {
  if (!rows.length) return '';
  const cols = Object.keys(rows[0]);
  const esc = v => { const t = String(v ?? ''); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  return [cols.join(','), ...rows.map(r => cols.map(c => esc(r[c])).join(','))].join('\n');
}
module.exports = { FinanceError, addTransaction, deleteTransaction, listTransactions, setBudget, budgetStatus, summary, insights, toCsv };
