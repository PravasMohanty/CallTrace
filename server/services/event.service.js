const crypto = require('crypto');
const db = require('../config/database');
const { httpError } = require('../middleware/error.middleware');
const sessionService = require('./session.service');

const allowedTransitions = {
  connected: ['connected'],
  disconnected: ['connected', 'reconnecting', 'disconnected'],
  reconnecting: ['disconnected', 'reconnecting'],
  reconnected: ['reconnecting', 'disconnected'],
  failed: ['connected', 'disconnected', 'reconnecting'],
  closed: ['connected', 'disconnected', 'reconnecting', 'failed']
};

function recordEvent(sessionId, input) {
  const session = sessionService.ensureSession(sessionId);
  if (session.status === 'ended') throw httpError(409, 'SESSION_NOT_ACTIVE', 'Events cannot be recorded for an ended session');

  const participant = db.prepare('SELECT * FROM participants WHERE id = ? AND session_id = ?').get(input.participantId, sessionId);
  if (!participant) throw httpError(404, 'PARTICIPANT_NOT_FOUND', 'Participant not found in this session');

  if (participant.status === 'left' && input.eventType !== 'closed') {
    throw httpError(409, 'PARTICIPANT_LEFT', 'Cannot update a participant who has left');
  }

  const allowed = allowedTransitions[input.eventType] || [];
  if (!allowed.includes(participant.status) && participant.status !== input.eventType) {
    throw httpError(409, 'INVALID_STATE_TRANSITION', `Cannot transition participant from ${participant.status} to ${input.eventType}`);
  }

  const eventId = input.eventId || crypto.randomUUID();
  const occurredAt = input.occurredAt || new Date().toISOString();
  const metadata = input.metadata ? JSON.stringify(input.metadata) : null;
  const statuses = {
    connected: 'connected', disconnected: 'disconnected', reconnecting: 'reconnecting',
    reconnected: 'connected', failed: 'failed', closed: 'left'
  };

  const transaction = db.transaction(() => {
    db.prepare(`INSERT INTO connection_events
      (id, session_id, participant_id, event_type, occurred_at, metadata)
      VALUES (?, ?, ?, ?, ?, ?)`).run(eventId, sessionId, participant.id, input.eventType, occurredAt, metadata);

    db.prepare(`UPDATE participants SET status = ?, left_at = ? WHERE id = ? AND session_id = ?`)
      .run(statuses[input.eventType], input.eventType === 'closed' ? occurredAt : null, participant.id, sessionId);
  });
  try {
    transaction();
  } catch (error) {
    if (error.code === 'SQLITE_CONSTRAINT_PRIMARYKEY') {
      throw httpError(409, 'DUPLICATE_EVENT', 'An event with this event ID already exists');
    }
    throw error;
  }

  const diagnostics = require('./diagnostics.service').refreshSessionMetrics(sessionId);
  const socket = require('../sockets/session.socket');
  const event = getEvent(eventId);
  socket.broadcast(sessionId, 'connection:event', event);
  socket.broadcast(sessionId, 'participant:updated', db.prepare('SELECT * FROM participants WHERE id = ?').get(participant.id));
  socket.broadcast(sessionId, 'diagnostics:updated', diagnostics);
  return event;
}

function getEvent(eventId) {
  return db.prepare('SELECT * FROM connection_events WHERE id = ?').get(eventId);
}

function getTimeline(sessionId, { limit = 100, offset = 0 } = {}) {
  sessionService.ensureSession(sessionId);
  return db.prepare(`SELECT * FROM connection_events
    WHERE session_id = ? ORDER BY occurred_at ASC, id ASC LIMIT ? OFFSET ?`)
    .all(sessionId, limit, offset);
}

module.exports = { recordEvent, getEvent, getTimeline };
