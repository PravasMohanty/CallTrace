const Database = require("better-sqlite3");
const path = require("path");
const fs = require("fs");

const dbDirectory = process.env.DB_PATH
  ? path.dirname(path.resolve(process.env.DB_PATH))
  : path.join(__dirname, "../data");

if (!fs.existsSync(dbDirectory)) {
  fs.mkdirSync(dbDirectory, { recursive: true });
}

const dbPath = process.env.DB_PATH
  ? path.resolve(process.env.DB_PATH)
  : path.join(dbDirectory, "calltrace.db");

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("busy_timeout = 5000");

const participantDefinition = db
  .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'participants'")
  .get();
if (participantDefinition && !participantDefinition.sql.includes("'reconnecting'")) {
  db.pragma("foreign_keys = OFF");
  const migrate = db.transaction(() => {
    db.exec("ALTER TABLE connection_events RENAME TO connection_events_legacy");
    db.exec("ALTER TABLE participants RENAME TO participants_legacy");

    db.exec(`CREATE TABLE participants (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      display_name TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'connected'
        CHECK (status IN ('connected', 'disconnected', 'reconnecting', 'failed', 'left')),
      joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      left_at TEXT,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      UNIQUE (id, session_id),
      UNIQUE (session_id, display_name)
    )`);

    db.exec(`INSERT INTO participants (id, session_id, display_name, status, joined_at, left_at)
      SELECT id, session_id, display_name, status, joined_at, left_at FROM participants_legacy`);

    db.exec(`CREATE TABLE connection_events (
      id TEXT PRIMARY KEY,
      session_id TEXT NOT NULL,
      participant_id TEXT NOT NULL,
      event_type TEXT NOT NULL CHECK (event_type IN ('connected','disconnected','reconnecting','reconnected','failed','closed')),
      occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      metadata TEXT,
      FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE,
      FOREIGN KEY (participant_id, session_id) REFERENCES participants(id, session_id) ON DELETE CASCADE
    )`);

    db.exec(`INSERT INTO connection_events (id, session_id, participant_id, event_type, occurred_at, metadata)
      SELECT id, session_id, participant_id, event_type, occurred_at, metadata FROM connection_events_legacy`);

    db.exec("DROP TABLE connection_events_legacy");
    db.exec("DROP TABLE participants_legacy");
  });
  migrate();
}

db.pragma("foreign_keys = ON");

const schemaPath = path.join(__dirname, "schema.sql");
const schema = fs.readFileSync(schemaPath, "utf8");
db.exec(schema);

module.exports = db;
