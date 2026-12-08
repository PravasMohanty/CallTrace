// Simulated demonstration data only: not real WebRTC or network measurements.
const BASE_URL = process.env.CALLTRACE_URL || 'http://127.0.0.1:3000/api';

async function post(path, body) {
  const response = await fetch(BASE_URL + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error?.message || 'Request failed');
  return data.data;
}

async function main() {
  const session = await post('/sessions', { name: 'Simulated Calltrace Demo' });
  const alice = await post(`/sessions/${session.id}/participants`, { displayName: 'Alice (simulated)' });
  const bob = await post(`/sessions/${session.id}/participants`, { displayName: 'Bob (simulated)' });

  for (const participant of [alice, bob]) {
    await post(`/sessions/${session.id}/events`, { participantId: participant.id, eventType: 'connected' });
  }

  await post(`/sessions/${session.id}/events`, { participantId: alice.id, eventType: 'disconnected', metadata: { reason: 'simulated' } });
  await new Promise((resolve) => setTimeout(resolve, 120));
  await post(`/sessions/${session.id}/events`, { participantId: alice.id, eventType: 'reconnecting' });
  await new Promise((resolve) => setTimeout(resolve, 120));
  await post(`/sessions/${session.id}/events`, { participantId: alice.id, eventType: 'reconnected', metadata: { simulatedDelayMs: 240 } });

  console.log(JSON.stringify({ simulated: true, sessionId: session.id, participantIds: [alice.id, bob.id] }, null, 2));
}

main().catch((error) => { console.error(error.message); process.exit(1); });
