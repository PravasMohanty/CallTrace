const express = require('express');
const controller = require('../controller/sessionController');
const { validate } = require('../middleware/validate.middleware');
const schemas = require('../middleware/validation.schemas');

const router = express.Router();

router.post('/', validate(schemas.createSessionSchema), controller.create);
router.get('/', validate(schemas.sessionListSchema, 'query'), controller.list);
router.get('/:sessionId', controller.get);
router.patch('/:sessionId/end', controller.end);
router.post('/:sessionId/participants', validate(schemas.participantSchema), controller.addParticipant);
router.get('/:sessionId/participants', controller.listParticipants);
router.post('/:sessionId/events', validate(schemas.eventSchema), controller.recordEvent);
router.get('/:sessionId/timeline', validate(schemas.paginationSchema, 'query'), controller.timeline);
router.get('/:sessionId/diagnostics', controller.diagnostics);

module.exports = router;
