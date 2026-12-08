-- ==========================================
-- CALLTRACE DATABASE SCHEMA
-- ==========================================

-- 1. SESSIONS
CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'ended', 'failed')),
    started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    ended_at TEXT,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- 2. PARTICIPANTS
CREATE TABLE IF NOT EXISTS participants (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    display_name TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'connected'
        CHECK (status IN ('connected', 'disconnected', 'reconnecting', 'failed', 'left')),
    joined_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    left_at TEXT,

    FOREIGN KEY (session_id)
        REFERENCES sessions(id)
        ON DELETE CASCADE,

    UNIQUE (id, session_id),
    UNIQUE (session_id, display_name)
);


-- 3. CONNECTION EVENTS
CREATE TABLE IF NOT EXISTS connection_events (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    participant_id TEXT NOT NULL,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'connected',
            'disconnected',
            'reconnecting',
            'reconnected',
            'failed',
            'closed'
        )),

    occurred_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    metadata TEXT,

    FOREIGN KEY (session_id)
        REFERENCES sessions(id)
        ON DELETE CASCADE,

    FOREIGN KEY (participant_id, session_id)
        REFERENCES participants(id, session_id)
        ON DELETE CASCADE
);


-- 4. SESSION METRICS
CREATE TABLE IF NOT EXISTS session_metrics (
    session_id TEXT PRIMARY KEY,

    total_interruptions INTEGER NOT NULL DEFAULT 0,
    total_reconnections INTEGER NOT NULL DEFAULT 0,
    failed_connections INTEGER NOT NULL DEFAULT 0,
    total_downtime_ms INTEGER NOT NULL DEFAULT 0,

    avg_recovery_ms REAL NOT NULL DEFAULT 0,
    reliability_pct REAL NOT NULL DEFAULT 100
        CHECK (reliability_pct BETWEEN 0 AND 100),

    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    FOREIGN KEY (session_id)
        REFERENCES sessions(id)
        ON DELETE CASCADE
);


-- ==========================================
-- INDEXES
-- ==========================================

CREATE INDEX IF NOT EXISTS idx_participants_session
ON participants(session_id);

CREATE INDEX IF NOT EXISTS idx_events_session
ON connection_events(session_id);

CREATE INDEX IF NOT EXISTS idx_events_participant
ON connection_events(participant_id);

CREATE INDEX IF NOT EXISTS idx_events_timestamp
ON connection_events(occurred_at);

CREATE INDEX IF NOT EXISTS idx_events_order
ON connection_events(session_id, occurred_at);
