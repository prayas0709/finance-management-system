const test = require('node:test'), assert = require('node:assert');
const { open } = require('../src/db'); const f = require('../src/finance'); const { seed } = require('../src/seed'); const { createServer } = require('../src/server');
function fresh() {
  const db = open();
  db.prepare("INSERT INTO categories(name,kind) VALUES ('Pay','income'),('Food','expense')").run();
  return db;
}
test('summary totals and savings rate', () => {
  const db = fresh();
  f.addTransaction(db, { date: '2026-05-01', amount: 1000, categoryId: 1 });
  f.addTransaction(db, { date: '2026-05-02', amount: 250.5, categoryId: 2 });
  const s = f.summary(db, '2026-05');
  assert.equal(s.income, 1000); assert.equal(s.expense, 250.5); assert.equal(s.savings, 749.5); assert.equal(s.savingsRate, 75);
});
test('money is exact: 0.1 + 0.2 style sums do not drift', () => {
  const db = fresh();
  for (let i = 0; i < 10; i++) f.addTransaction(db, { date: '2026-05-01', amount: 0.1, categoryId: 2 });
  assert.equal(f.summary(db, '2026-05').expense, 1);
});
test('validation: amount, date, category', () => {
  const db = fresh();
  assert.throws(() => f.addTransaction(db, { date: '2026-05-01', amount: 0, categoryId: 2 }), /greater than 0/);
  assert.throws(() => f.addTransaction(db, { date: '2026-02-31', amount: 5, categoryId: 2 }), /real date/);
  assert.throws(() => f.addTransaction(db, { date: '2026-05-01', amount: 5, categoryId: 99 }), /Unknown/);
});
test('budget status ok / warn / over and income budgets rejected', () => {
  const db = fresh();
  f.setBudget(db, { categoryId: 2, month: '2026-05', limit: 100 });
  const st = () => f.budgetStatus(db, '2026-05')[0];
  f.addTransaction(db, { date: '2026-05-01', amount: 50, categoryId: 2 }); assert.equal(st().status, 'ok');
  f.addTransaction(db, { date: '2026-05-02', amount: 35, categoryId: 2 }); assert.equal(st().status, 'warn');
  f.addTransaction(db, { date: '2026-05-03', amount: 30, categoryId: 2 }); assert.equal(st().status, 'over'); assert.equal(st().remaining, -15);
  assert.throws(() => f.setBudget(db, { categoryId: 1, month: '2026-05', limit: 5 }), /expense/);
});
test('budget upsert replaces the limit', () => {
  const db = fresh();
  f.setBudget(db, { categoryId: 2, month: '2026-05', limit: 100 }); f.setBudget(db, { categoryId: 2, month: '2026-05', limit: 300 });
  assert.equal(f.budgetStatus(db, '2026-05')[0].budget, 300);
});
test('insights flag over-budget and month-on-month jumps', () => {
  const db = fresh();
  f.addTransaction(db, { date: '2026-04-05', amount: 1000, categoryId: 2 });
  f.addTransaction(db, { date: '2026-05-05', amount: 2000, categoryId: 2 });
  f.setBudget(db, { categoryId: 2, month: '2026-05', limit: 1500 });
  const t = f.insights(db, '2026-05').map(i => i.text).join('|');
  assert.match(t, /over budget by/); assert.match(t, /up 100%/);
});
test('delete and filter', () => {
  const db = fresh();
  const id = f.addTransaction(db, { date: '2026-05-01', amount: 5, categoryId: 2, note: 'coffee' });
  assert.equal(f.listTransactions(db, { q: 'cof' }).length, 1);
  f.deleteTransaction(db, id); assert.equal(f.listTransactions(db).length, 0);
  assert.throws(() => f.deleteTransaction(db, id), /Not found/);
});
test('seed + HTTP: summary, bad input 400, csv', async () => {
  const db = open(); seed(db); const srv = createServer(db).listen(0); const base = `http://127.0.0.1:${srv.address().port}`;
  try {
    const s = await (await fetch(base + '/api/summary')).json(); assert.ok(s.income > 0 && s.trend.length === 6);
    const bad = await fetch(base + '/api/transactions', { method: 'POST', body: JSON.stringify({ date: 'nope', amount: 5, categoryId: 1 }) }); assert.equal(bad.status, 400);
    assert.match(await (await fetch(base + '/api/export/transactions.csv')).text(), /^id,date,amount/);
  } finally { srv.close(); }
});
