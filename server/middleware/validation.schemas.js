const { z } = require('zod');

const createSessionSchema = z.object({
  name: z.string().trim().min(1).max(120)
}).strict();

const participantSchema = z.object({
  displayName: z.string().trim().min(1).max(80)
}).strict();

const eventSchema = z.object({
  participantId: z.string().min(1),
  eventType: z.enum(['connected', 'disconnected', 'reconnecting', 'reconnected', 'failed', 'closed']),
  occurredAt: z.string().datetime({ offset: true }).optional(),
  eventId: z.string().min(1).optional(),
  metadata: z.record(z.string(), z.unknown()).optional()
}).strict();

const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(100),
  offset: z.coerce.number().int().min(0).default(0)
});

const sessionListSchema = z.object({
  limit: z.coerce.number().int().min(1).max(500).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  status: z.enum(['active', 'ended', 'failed']).optional()
});

module.exports = { createSessionSchema, participantSchema, eventSchema, paginationSchema, sessionListSchema };
