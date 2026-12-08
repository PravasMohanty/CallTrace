const sessionService = require('../services/session.service');
const eventService = require('../services/event.service');
const diagnosticsService = require('../services/diagnostics.service');

function asyncHandler(handler) {
  return (req, res, next) => Promise.resolve(handler(req, res, next)).catch(next);
}

const sessionController = {
  create: asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, data: sessionService.createSession(req.body) });
  }),
  list: asyncHandler(async (req, res) => {
    const data = sessionService.listSessions(req.query);
    res.json({ success: true, data, pagination: { limit: req.query.limit, offset: req.query.offset } });
  }),
  get: asyncHandler(async (req, res) => {
    res.json({ success: true, data: sessionService.getSession(req.params.sessionId) });
  }),
  end: asyncHandler(async (req, res) => {
    res.json({ success: true, data: sessionService.endSession(req.params.sessionId) });
  }),
  addParticipant: asyncHandler(async (req, res) => {
    const participant = sessionService.addParticipant(req.params.sessionId, req.body);
    res.status(201).json({ success: true, data: participant });
  }),
  listParticipants: asyncHandler(async (req, res) => {
    res.json({ success: true, data: sessionService.listParticipants(req.params.sessionId) });
  }),
  recordEvent: asyncHandler(async (req, res) => {
    const event = eventService.recordEvent(req.params.sessionId, req.body);
    res.status(201).json({ success: true, data: event });
  }),
  timeline: asyncHandler(async (req, res) => {
    const data = eventService.getTimeline(req.params.sessionId, req.query);
    res.json({ success: true, data, pagination: { limit: req.query.limit, offset: req.query.offset } });
  }),
  diagnostics: asyncHandler(async (req, res) => {
    sessionService.ensureSession(req.params.sessionId);
    res.json({ success: true, data: diagnosticsService.calculateSession(req.params.sessionId) });
  })
};

module.exports = sessionController;
