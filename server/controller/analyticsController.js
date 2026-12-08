const db = require('../config/database');
const diagnostics = require('../services/diagnostics.service');
const { httpError } = require('../middleware/error.middleware');

function summary(req, res) {
  const totals = db.prepare(`SELECT
    (SELECT COUNT(*) FROM sessions) AS totalSessions,
    (SELECT COUNT(*) FROM sessions WHERE status = 'active') AS activeSessions,
    (SELECT COUNT(*) FROM sessions WHERE status = 'ended') AS endedSessions,
    (SELECT COUNT(*) FROM participants) AS totalParticipants,
    (SELECT COUNT(*) FROM connection_events WHERE event_type = 'disconnected') AS totalInterruptions,
    (SELECT COUNT(*) FROM connection_events WHERE event_type = 'reconnected') AS totalReconnections,
    (SELECT COUNT(*) FROM connection_events WHERE event_type = 'failed') AS failedConnections`).get();

  const metrics = db.prepare('SELECT avg_recovery_ms, reliability_pct FROM session_metrics').all();
  const averageRecoveryMs = metrics.length
    ? metrics.reduce((sum, metric) => sum + metric.avg_recovery_ms, 0) / metrics.length
    : 0;
  const overallAvailability = metrics.length
    ? metrics.reduce((sum, metric) => sum + metric.reliability_pct, 0) / metrics.length
    : 100;

  res.json({
    success: true,
    data: {
      ...totals,
      averageRecoveryMs: Number(averageRecoveryMs.toFixed(2)),
      overallObservedAvailabilityPct: Number(overallAvailability.toFixed(2)),
      metricType: 'simulated application-level availability'
    }
  });
}

function sessionAnalytics(req, res) {
  const result = diagnostics.calculateSession(req.params.sessionId);
  if (!result) throw httpError(404, 'SESSION_NOT_FOUND', 'Session not found');
  res.json({ success: true, data: result });
}

function participantAnalytics(req, res) {
  const participant = db.prepare('SELECT * FROM participants WHERE id = ?').get(req.params.participantId);
  if (!participant) throw httpError(404, 'PARTICIPANT_NOT_FOUND', 'Participant not found');

  const events = db.prepare(`SELECT * FROM connection_events
    WHERE participant_id = ? ORDER BY occurred_at ASC, id ASC`).all(req.params.participantId);
  const session = diagnostics.calculateSession(participant.session_id);
  const participantMetric = session?.participants.find((item) => item.participantId === participant.id);
  res.json({ success: true, data: { participant, events, diagnostics: participantMetric } });
}

module.exports = { summary, sessionAnalytics, participantAnalytics }; 
