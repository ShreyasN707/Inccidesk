const { z } = require('zod');

const id = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');
const severity = z.enum(['P1', 'P2', 'P3']);

exports.register = z.object({
  name: z.string().trim().min(1).max(80),
  email: z.email().max(120),
  password: z.string().min(8).max(72),
});
exports.login = z.object({ email: z.email(), password: z.string().min(1).max(72) });

exports.alert = z.object({
  service: z.string().trim().min(1).max(80),
  title: z.string().trim().min(1).max(200),
  severity: severity.default('P3'),
  message: z.string().max(2000).default(''),
  dedupKey: z.string().max(200).optional(),
  externalId: z.string().max(200).optional(),
  source: z.string().max(40).default('webhook'),
});

exports.incidentQuery = z.object({
  status: z.enum(['active', 'open', 'acknowledged', 'resolved', 'all']).default('active'),
  severity: severity.optional(),
  service: z.string().max(80).optional(),
  assignee: z.union([z.literal('me'), z.literal('none'), id]).optional(),
  q: z.string().max(100).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

exports.status = z.object({
  to: z.enum(['acknowledged', 'resolved', 'open']),
  note: z.string().trim().max(1000).optional(),
}).refine((b) => b.to !== 'resolved' || b.note, { message: 'A resolution note is required', path: ['note'] });

exports.assign = z.object({ assigneeId: id.nullable() });
exports.setSeverity = z.object({ severity });
exports.comment = z.object({ text: z.string().trim().min(1).max(2000) });

exports.runbook = z.object({
  title: z.string().trim().min(1).max(120),
  service: z.string().trim().min(1).max(80),
  alertTitle: z.string().trim().max(200).nullish(),
  steps: z.string().trim().min(1).max(20000),
});

exports.userPatch = z.object({ role: z.enum(['admin', 'engineer']).optional(), isActive: z.boolean().optional() });
exports.servicePatch = z.object({ displayName: z.string().trim().min(1).max(80).optional(), status: z.enum(['mapped', 'unmapped']).optional() });
exports.apiKey = z.object({ name: z.string().trim().min(1).max(60) });
