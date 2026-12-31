const path = require('path');
const Database = require('better-sqlite3');

// Build the full path to the database file in the project root
const dbPath = path.join(__dirname, 'student_tasks.db');

// Open (or create) the SQLite database
const db = new Database(dbPath);
console.log('Connected to SQLite database.');

// Enable foreign key constraints
db.pragma('foreign_keys = ON');

// Create the users table
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE,
    password_hash TEXT NOT NULL
  )
`);

// Create the tasks table
db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    description TEXT,
    status TEXT NOT NULL DEFAULT 'Pending',
    priority TEXT NOT NULL DEFAULT 'Medium',
    due_date TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id)
  )
`);

const columns = db
  .prepare('PRAGMA table_info(tasks)')
  .all()
  .map((col) => col.name);
if (!columns.includes('priority')) {
  db.exec(
    "ALTER TABLE tasks ADD COLUMN priority TEXT NOT NULL DEFAULT 'Medium'",
  );
}
if (!columns.includes('due_date')) {
  db.exec('ALTER TABLE tasks ADD COLUMN due_date TEXT');
}

console.log('Database tables are ready.');

// Export the database connection for other files to use
module.exports = db;
