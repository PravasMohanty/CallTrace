const db = require('../config/database');

function parseIso(value, fallback) {
  const time = value ? Date.parse(value) : NaN;
  return Number.isFinite(time) ? time : fallback;
}

function calculateSession(sessionId) {
  const session = db.prepare('SELECT * FROM sessions WHERE id = ?').get(sessionId);
  if (!session) return null;

  const events = db.prepare(`SELECT * FROM connection_events
    WHERE session_id = ? ORDER BY occurred_at ASC, id ASC`).all(sessionId);
  const participants = db.prepare(`SELECT * FROM participants
    WHERE session_id = ? ORDER BY joined_at ASC`).all(sessionId);

  const windowStart = parseIso(session.started_at, 0);
  const latestEvent = events.length ? parseIso(events[events.length - 1].occurred_at, windowStart) : windowStart;
  const windowEnd = session.ended_at
    ? parseIso(session.ended_at, latestEvent)
    : latestEvent > windowStart ? latestEvent : Date.now();
  const observedWindowMs = Math.max(0, windowEnd - windowStart);

  let interruptions = 0;
  let reconnections = 0;
  let failedConnections = 0;
  let totalDowntimeMs = 0;
  const recoveryTimes = [];
  const participantStats = [];

  for (const participant of participants) {
    let interruptedAt = null;
    let participantDowntime = 0;
    let participantInterruptions = 0;
    let participantReconnections = 0;
    let participantFailures = 0;
    const participantEvents = events.filter((event) => event.participant_id === participant.id);

    for (const event of participantEvents) {
      const at = parseIso(event.occurred_at, windowStart);
      if (event.event_type === 'disconnected') {
        if (interruptedAt === null) {
          interruptedAt = at;
          interruptions += 1;
          participantInterruptions += 1;
        }
      } else if (event.event_type === 'reconnected') {
        if (interruptedAt !== null) {
          const recovery = Math.max(0, at - interruptedAt);
          participantDowntime += recovery;
          totalDowntimeMs += recovery;
          recoveryTimes.push(recovery);
          reconnections += 1;
          participantReconnections += 1;
          interruptedAt = null;
        }
      } else if (event.event_type === 'failed') {
        failedConnections += 1;
        participantFailures += 1;
      }
    }

    if (interruptedAt !== null) {
      const unresolvedDowntime = Math.max(0, windowEnd - interruptedAt);
      participantDowntime += unresolvedDowntime;
      totalDowntimeMs += unresolvedDowntime;
    }

    const availability = observedWindowMs === 0 ? 100
      : Math.max(0, Math.min(100, ((observedWindowMs - participantDowntime) / observedWindowMs) * 100));

    participantStats.push({
      participantId: participant.id,
      displayName: participant.display_name,
      interruptions: participantInterruptions,
      reconnections: participantReconnections,
      failedConnections: participantFailures,
      downtimeMs: participantDowntime,
      reliabilityPct: Number(availability.toFixed(2))
    });
  }

  const combinedDowntime = participants.length === 0
    ? 0
    : participantStats.reduce((sum, item) => sum + item.downtimeMs, 0);
  const denominator = observedWindowMs * Math.max(1, participants.length);
  const reliabilityPct = denominator === 0
    ? 100
    : Number(Math.max(0, Math.min(100, 100 * (1 - combinedDowntime / denominator))).toFixed(2));
  const avgRecoveryMs = recoveryTimes.length
    ? Number((recoveryTimes.reduce((sum, value) => sum + value, 0) / recoveryTimes.length).toFixed(2))
    : 0;

  return {
    sessionId,
    observationWindow: {
      startedAt: session.started_at,
      endedAt: session.ended_at,
      windowEnd: new Date(windowEnd).toISOString(),
      observedWindowMs
    },
    totalInterruptions: interruptions,
    totalReconnections: reconnections,
    failedConnections,
    totalDowntimeMs,
    averageRecoveryMs: avgRecoveryMs,
    reliabilityPct,
    participants: participantStats,
    metricType: 'simulated application-level availability'
  };
}

function refreshSessionMetrics(sessionId) {
  const metrics = calculateSession(sessionId);
  if (!metrics) return null;
  db.prepare(`UPDATE session_metrics SET
    total_interruptions = ?, total_reconnections = ?, failed_connections = ?,
    total_downtime_ms = ?, avg_recovery_ms = ?, reliability_pct = ?, updated_at = ?
    WHERE session_id = ?`).run(
    metrics.totalInterruptions, metrics.totalReconnections, metrics.failedConnections,
    metrics.totalDowntimeMs, metrics.averageRecoveryMs, metrics.reliabilityPct,
    new Date().toISOString(), sessionId
  );
  return metrics;
}

module.exports = { calculateSession, refreshSessionMetrics };
