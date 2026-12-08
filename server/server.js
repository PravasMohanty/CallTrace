require('dotenv').config();

const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const db = require('./config/database');
const sessionRouter = require('./routes/sessionRoutes');
const analysisRouter = require('./routes/analyticsRoutes');
const socketSetup = require('./sockets/session.socket');
const { notFound, errorHandler } = require('./middleware/error.middleware');

const app = express();
const httpServer = http.createServer(app);
const io = new Server(httpServer, { cors: { origin: process.env.CORS_ORIGIN || false } });

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    data: { status: 'healthy', service: 'CallTrace', database: 'connected' }
  });
});

app.use('/api/sessions', sessionRouter);
app.use('/api/analysis', analysisRouter);
app.use(notFound);
app.use(errorHandler);

socketSetup.configure(io);

const port = Number(process.env.PORT || 3001);

function start() {
  return httpServer.listen(port, () => {
    console.log(`CallTrace is listening on port ${port}`);
  });
}

function shutdown(signal) {
  console.log(`Received ${signal}; shutting down gracefully`);
  io.close(() => {
    httpServer.close(() => {
      db.close();
      process.exit(0);
    });
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

if (require.main === module) start();

module.exports = { app, httpServer, io, start };
