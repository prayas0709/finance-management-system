const { open } = require('./db');
const f = require('./finance');

function seed(db) {
  if (db.prepare('SELECT COUNT(*) c FROM categories').get().c) return;
  const cats = [['Salary', 'income'], ['Freelance', 'income'], ['Rent', 'expense'], ['Groceries', 'expense'], ['Transport', 'expense'],
    ['Eating out', 'expense'], ['Utilities', 'expense'], ['Entertainment', 'expense'], ['Health', 'expense'], ['Shopping', 'expense']];
  cats.forEach(c => db.prepare('INSERT INTO categories(name,kind) VALUES (?,?)').run(...c));
  const id = n => db.prepare('SELECT id FROM categories WHERE name=?').get(n).id;
  let s = 7; const r = () => (s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const now = new Date(), months = [];
  for (let i = 5; i >= 0; i--) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`); }
  months.forEach((mo, i) => {
    const add = (day, amt, cat, note) => f.addTransaction(db, { date: `${mo}-${String(day).padStart(2, '0')}`, amount: amt, categoryId: id(cat), note });
    add(1, 65000, 'Salary', 'Monthly salary'); if (r() < .6) add(12, 8000 + Math.round(r() * 12000), 'Freelance', 'Freelance project');
    add(3, 18000, 'Rent', 'Flat rent'); add(8, 2200 + Math.round(r() * 800), 'Utilities', 'Electricity and internet');
    for (let k = 0; k < 6; k++) add(2 + k * 4, 600 + Math.round(r() * 1400), 'Groceries', 'Groceries');
    for (let k = 0; k < 8; k++) add(1 + k * 3, 80 + Math.round(r() * 300), 'Transport', 'Metro and cabs');
    for (let k = 0; k < 7; k++) add(2 + k * 4, 250 + Math.round(r() * (i === 5 ? 1400 : 700)), 'Eating out', 'Restaurant');
    add(14, 499 + Math.round(r() * 800), 'Entertainment', 'Streaming and movies'); add(20, 600 + Math.round(r() * 2500), 'Health', 'Pharmacy');
    add(22, 1500 + Math.round(r() * 5000), 'Shopping', 'Online shopping');
    for (const [c, l] of [['Rent', 18000], ['Groceries', 9000], ['Transport', 3000], ['Eating out', 4500], ['Utilities', 3000], ['Entertainment', 1500], ['Shopping', 5000]])
      f.setBudget(db, { categoryId: id(c), month: mo, limit: l });
  });
}
if (require.main === module) { const file = process.env.DB_FILE || 'finance.db'; const db = open(file); seed(db); console.log('Seeded', file); }
module.exports = { seed };
