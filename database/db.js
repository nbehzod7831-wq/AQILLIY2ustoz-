const { DatabaseSync } = require("node:sqlite");
const path = require("path");
const fs = require("fs");

const folder = path.join(__dirname);
fs.mkdirSync(folder, { recursive: true });

const db = new DatabaseSync(
  path.join(folder, "aqlliy-ustoz.db")
);

db.exec(`
PRAGMA journal_mode = WAL;

CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  name TEXT DEFAULT 'Oquvchi',
  level TEXT DEFAULT 'O‘rtacha',
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS conversations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  fan TEXT,
  mode TEXT,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(student_id) REFERENCES students(id)
);

CREATE TABLE IF NOT EXISTS topics (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  fan TEXT,
  topic TEXT NOT NULL,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS test_results (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL,
  fan TEXT,
  score REAL,
  total INTEGER,
  created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

console.log("AQLLIY USTOZ bazasi tayyor!");

module.exports = db;
