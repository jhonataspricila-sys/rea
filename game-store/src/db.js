const path = require('node:path');
const Database = require('better-sqlite3');

const db = new Database(path.join(__dirname, '..', 'data', 'store.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS products (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    name       TEXT    NOT NULL,
    price_cents INTEGER NOT NULL,
    description TEXT,
    delivery_url TEXT,
    active     INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS orders (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    txid        TEXT    NOT NULL UNIQUE,
    product_id  INTEGER NOT NULL,
    customer_name  TEXT NOT NULL,
    customer_email TEXT,
    amount_cents   INTEGER NOT NULL,
    status      TEXT    NOT NULL DEFAULT 'pending',
    notified    INTEGER NOT NULL DEFAULT 0,
    created_at  TEXT    NOT NULL DEFAULT (datetime('now')),
    paid_at     TEXT,
    FOREIGN KEY (product_id) REFERENCES products(id)
  );
`);

const seed = db.prepare('SELECT COUNT(*) AS n FROM products').get();
if (seed.n === 0) {
  db.prepare(
    'INSERT INTO products (name, price_cents, description, delivery_url) VALUES (?, ?, ?, ?)'
  ).run('Produto Exemplo', 2990, 'Edite este produto no banco de dados.', 'https://exemplo.com/download');
}

module.exports = db;
