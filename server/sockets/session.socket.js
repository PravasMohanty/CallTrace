let ioInstance;

function configure(io) {
  ioInstance = io;
  io.on('connection', (socket) => {
    socket.on('session:join', (payload = {}, acknowledgement) => {
      const sessionId = typeof payload === 'string' ? payload : payload.sessionId;
      const db = require('../config/database');
      const session = sessionId
        ? db.prepare('SELECT id FROM sessions WHERE id = ?').get(sessionId)
        : null;

      if (!session) {
        const response = { success: false, error: 'Session not found' };
        if (typeof acknowledgement === 'function') acknowledgement(response);
        return;
      }

      socket.join(`session:${sessionId}`);
      socket.data.sessionId = sessionId;
      const response = { success: true, sessionId };
      if (typeof acknowledgement === 'function') acknowledgement(response);
    });

    socket.on('disconnect', () => {
      if (socket.data.sessionId) socket.leave(`session:${socket.data.sessionId}`);
    });
  });
}

function broadcast(sessionId, eventName, payload) {
  if (ioInstance) ioInstance.to(`session:${sessionId}`).emit(eventName, payload);
}

module.exports = { configure, broadcast };
