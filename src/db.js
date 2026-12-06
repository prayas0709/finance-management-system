const { DatabaseSync } = require('node:sqlite');
function open(file = ':memory:') {
  const db = new DatabaseSync(file);
  db.exec(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY, name TEXT NOT NULL UNIQUE,
      kind TEXT NOT NULL CHECK (kind IN ('income','expense')));
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY, date TEXT NOT NULL CHECK (date GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
      amount_paise INTEGER NOT NULL CHECK (amount_paise > 0),
      category_id INTEGER NOT NULL REFERENCES categories(id),
      note TEXT DEFAULT '');
    CREATE TABLE IF NOT EXISTS budgets (
      category_id INTEGER NOT NULL REFERENCES categories(id),
      month TEXT NOT NULL CHECK (month GLOB '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
      limit_paise INTEGER NOT NULL CHECK (limit_paise > 0),
      PRIMARY KEY (category_id, month));
  `);
  return db;
}
module.exports = { open };
