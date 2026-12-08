process.env.DB_PATH = '/tmp/calltrace-test-' + process.pid + '.db';
process.env.NODE_ENV = 'test';

const { expect } = require('chai');
const request = require('supertest');
const fs = require('fs');

const { app } = require('../server');
const db = require('../config/database');

describe('CallTrace API', function () {
  after(function () {
    db.close();
    if (fs.existsSync(process.env.DB_PATH)) fs.unlinkSync(process.env.DB_PATH);
  });

  let sessionId;
  let participantId;

  it('returns a health response', async function () {
    const res = await request(app).get('/api/health');
    expect(res.status).to.equal(200);
    expect(res.body.success).to.equal(true);
  });

  it('creates and retrieves a session', async function () {
    const created = await request(app).post('/api/sessions').send({ name: 'Test Session' });
    expect(created.status).to.equal(201);
    sessionId = created.body.data.id;

    const retrieved = await request(app).get('/api/sessions/' + sessionId);
    expect(retrieved.status).to.equal(200);
    expect(retrieved.body.data.name).to.equal('Test Session');
  });

  it('rejects invalid session input', async function () {
    const res = await request(app).post('/api/sessions').send({ name: '' });
    expect(res.status).to.equal(400);
    expect(res.body.error.code).to.equal('VALIDATION_ERROR');
  });

  it('adds a participant', async function () {
    const res = await request(app)
      .post('/api/sessions/' + sessionId + '/participants')
      .send({ displayName: 'Alice' });
    expect(res.status).to.equal(201);
    participantId = res.body.data.id;
  });

  it('records ordered lifecycle events', async function () {
    const disconnectedAt = new Date(Date.now() - 5000).toISOString();
    const reconnectedAt = new Date(Date.now()).toISOString();

    let res = await request(app).post('/api/sessions/' + sessionId + '/events').send({
      participantId,
      eventType: 'disconnected',
      occurredAt: disconnectedAt
    });
    expect(res.status).to.equal(201);

    res = await request(app).post('/api/sessions/' + sessionId + '/events').send({
      participantId,
      eventType: 'reconnected',
      occurredAt: reconnectedAt
    });
    expect(res.status).to.equal(201);

    const timeline = await request(app).get('/api/sessions/' + sessionId + '/timeline');
    expect(timeline.body.data.map((event) => event.event_type)).to.deep.equal(['disconnected', 'reconnected']);
  });

  it('calculates completed recovery downtime', async function () {
    const res = await request(app).get('/api/sessions/' + sessionId + '/diagnostics');
    expect(res.status).to.equal(200);
    expect(res.body.data.totalInterruptions).to.equal(1);
    expect(res.body.data.totalReconnections).to.equal(1);
    expect(res.body.data.averageRecoveryMs).to.be.at.least(4000);
  });

  it('rejects events for another participant/session pairing', async function () {
    const res = await request(app).post('/api/sessions/' + sessionId + '/events').send({
      participantId: '00000000-0000-0000-0000-000000000000',
      eventType: 'connected'
    });
    expect(res.status).to.equal(404);
  });

  it('ends a session exactly once', async function () {
    const ended = await request(app).patch('/api/sessions/' + sessionId + '/end');
    expect(ended.status).to.equal(200);

    const repeated = await request(app).patch('/api/sessions/' + sessionId + '/end');
    expect(repeated.status).to.equal(409);
  });
});
