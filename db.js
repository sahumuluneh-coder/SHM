import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";

const dbPath = process.env.DATABASE_PATH || "./data/shamo.sqlite";
fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
export const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  telegram_id TEXT PRIMARY KEY, first_name TEXT, username TEXT,
  role TEXT NOT NULL DEFAULT 'customer', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS suppliers (
  id INTEGER PRIMARY KEY AUTOINCREMENT, telegram_id TEXT NOT NULL,
  supplier_type TEXT NOT NULL, business_name TEXT, phone TEXT, area TEXT,
  verification_status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS listings (
  id INTEGER PRIMARY KEY AUTOINCREMENT, supplier_id INTEGER NOT NULL,
  category TEXT NOT NULL, item_name TEXT NOT NULL, description TEXT,
  quantity REAL NOT NULL, unit TEXT NOT NULL, area TEXT NOT NULL,
  rate REAL NOT NULL, rate_unit TEXT NOT NULL,
  availability TEXT, status TEXT NOT NULL DEFAULT 'pending',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(supplier_id) REFERENCES suppliers(id)
);
CREATE TABLE IF NOT EXISTS rental_requests (
  id INTEGER PRIMARY KEY AUTOINCREMENT, telegram_id TEXT NOT NULL,
  category TEXT NOT NULL, specification TEXT, quantity REAL NOT NULL,
  unit TEXT NOT NULL, area TEXT NOT NULL, start_date TEXT,
  duration TEXT NOT NULL, notes TEXT, status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS transactions (
  id INTEGER PRIMARY KEY AUTOINCREMENT, request_id INTEGER NOT NULL,
  listing_id INTEGER NOT NULL, rental_value REAL NOT NULL,
  fixed_fee REAL NOT NULL, percentage_rate REAL NOT NULL,
  total_fee REAL NOT NULL, supplier_share REAL NOT NULL,
  customer_share REAL NOT NULL, status TEXT NOT NULL DEFAULT 'proposed',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(request_id) REFERENCES rental_requests(id),
  FOREIGN KEY(listing_id) REFERENCES listings(id)
);
`);

const admins = (process.env.ADMIN_TELEGRAM_IDS || "").split(",").map(x=>x.trim()).filter(Boolean);
export function upsertUser(user) {
  const role = admins.includes(String(user.id)) ? "admin" : "customer";
  db.prepare(`INSERT INTO users(telegram_id,first_name,username,role) VALUES(?,?,?,?)
    ON CONFLICT(telegram_id) DO UPDATE SET first_name=excluded.first_name,
    username=excluded.username, role=excluded.role`)
    .run(String(user.id), user.first_name || "", user.username || "", role);
  return db.prepare("SELECT * FROM users WHERE telegram_id=?").get(String(user.id));
}
