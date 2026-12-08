const crypto = require('crypto');
const db = require('../config/database');
const { httpError } = require('../middleware/error.middleware');

function ensureSession(sessionId) {
  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId);
  if (!session) throw httpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  return session;
}

function createSession(input) {
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  db.prepare(`INSERT INTO sessions (id, name, status, started_at, created_at)
              VALUES (?, ?, 'active', ?, ?)`).run(id, input.name, now, now);
  db.prepare(`INSERT INTO session_metrics (session_id) VALUES (?)`).run(id);
  return getSession(id);
}

function getSession(sessionId) {
  return ensureSession(sessionId);
}

function listSessions({ limit = 50, offset = 0, status } = {}) {
  let sql = 'SELECT * FROM sessions';
  const params = [];
  if (status) {
    sql += ' WHERE status = ?';
    params.push(status);
  }
  sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);
  return db.prepare(sql).all(...params);
}

function endSession(sessionId) {
  const session = ensureSession(sessionId);
  if (session.status === 'ended') {
    throw httpError(409, 'SESSION_ALREADY_ENDED', 'Session has already ended');
  }
  const now = new Date().toISOString();
  db.prepare("UPDATE sessions SET status = 'ended', ended_at = ? WHERE id = ?").run(now, sessionId);
  return getSession(sessionId);
}

function addParticipant(sessionId, input) {
  const session = ensureSession(sessionId);
  if (session.status !== 'active') throw httpError(409, 'SESSION_NOT_ACTIVE', 'Participants can only be added to active sessions');

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  try {
    db.prepare(`INSERT INTO participants (id, session_id, display_name, status, joined_at)
                VALUES (?, ?, ?, 'connected', ?)`).run(id, sessionId, input.displayName, now);
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      throw httpError(409, 'PARTICIPANT_EXISTS', 'A participant with this display name already exists in the session');
    }
    throw error;
  }
  return db.prepare('SELECT * FROM participants WHERE id = ?').get(id);
}

function listParticipants(sessionId) {
  ensureSession(sessionId);
  return db.prepare('SELECT * FROM participants WHERE session_id = ? ORDER BY joined_at ASC').all(sessionId);
}

function getParticipant(participantId) {
  const participant = db.prepare('SELECT * FROM participants WHERE id = ?').get(participantId);
  if (!participant) throw httpError(404, 'PARTICIPANT_NOT_FOUND', 'Participant not found');
  return participant;
}

module.exports = { createSession, getSession, listSessions, endSession, addParticipant, listParticipants, getParticipant, ensureSession };
