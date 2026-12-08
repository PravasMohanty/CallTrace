const express = require('express');
const controller = require('../controller/analyticsController');

const router = express.Router();

router.get('/summary', controller.summary);
router.get('/sessions/:sessionId', controller.sessionAnalytics);
router.get('/participants/:participantId', controller.participantAnalytics);

module.exports = router;
