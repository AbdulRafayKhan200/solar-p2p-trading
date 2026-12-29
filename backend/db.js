const { DatabaseSync } = require("node:sqlite");
const db = new DatabaseSync("solar.db");
db.exec(`
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, username TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL, wallet TEXT UNIQUE, role TEXT NOT NULL DEFAULT 'user', approved INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS readings(id INTEGER PRIMARY KEY, user_id INTEGER REFERENCES users(id),
  generated INTEGER, used INTEGER, surplus INTEGER, tx TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP);
CREATE TABLE IF NOT EXISTS logs(id INTEGER PRIMARY KEY, actor TEXT, action TEXT, at TEXT DEFAULT CURRENT_TIMESTAMP);
`);
module.exports = db;
