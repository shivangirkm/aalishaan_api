import {installPortal} from './portal/aalishaan.mjs';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { randomUUID } from 'node:crypto';
import { ZodError } from 'zod';
import { catalog } from './catalog.js';
import { auth } from './auth.js';
import { customer } from './customer.js';
import { admin } from './admin.js';
import { fail } from './shared.js';

export function createApp(db, config, provider) {
  const app = express(),
    api = express.Router();
  app.disable('x-powered-by');
  app.use(helmet({ strictTransportSecurity: config.live ? undefined : false }));
  app.use((req, res, next) => {
    res.locals.id = randomUUID();
    res.set('X-Request-Id', res.locals.id);
    res.set('Cache-Control', 'no-store');
    next();
  });
  const limit = (n) =>
    rateLimit({
      windowMs: 60000,
      limit: n,
      standardHeaders: 'draft-7',
      legacyHeaders: false,
      handler: (req, res) =>
        fail(res, 429, 'RATE_LIMIT', 'Too many requests. Try again in a minute.'),
    });
  if (!config.live && config.mode === 'demo') {
    app.get('/', (req, res) => res.redirect('/lab/'));
    app.use('/lab', express.static('lab'));
  }
  if (!config.live) app.use('/media', express.static('media', { index: false, redirect: false }));
  app.use('/api/v1', limit(240), express.json({ limit: '96kb' }), api);
  catalog(api, db);
  auth(api, db, config, limit(25), provider);
  customer(api, db);
  admin(api, db);
  installPortal(app, api, db, config);
  app.use((req, res) => fail(res, 404, 'NOT_FOUND', 'Check the URL and HTTP method.'));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof ZodError) {
      const fields = {};
      for (const issue of err.issues) fields[issue.path.join('.') || 'body'] = issue.message;
      return fail(res, 422, 'VALIDATION_ERROR', 'Please check the highlighted fields.', fields);
    }
    if (err.key && Number.isInteger(err.status)) return fail(res, err.status, err.key, err.message);
    if (err.code === '23505') return fail(res, 409, 'DUPLICATE', 'This record already exists.');
    if (err.code === '23503')
      return fail(
        res,
        409,
        'RELATED_RECORD',
        'Check the linked record or remove its dependencies first.',
      );
    if (err.status === 400 || err instanceof URIError)
      return fail(res, 400, 'BAD_REQUEST', 'Invalid JSON or URL.');
    if (err.status === 413) return fail(res, 413, 'TOO_LARGE', 'Reduce the request size.');
    if (err.status === 415) return fail(res, 415, 'UNSUPPORTED_BODY', 'Use UTF-8 JSON.');
    if (err.status === 416) return fail(res, 416, 'INVALID_RANGE', 'Invalid media range.');
    console.error('Request failed', res.locals.id, err.code || err.name);
    return fail(res, 500, 'INTERNAL_ERROR', 'Something went wrong. Please try again.');
  });
  return app;
}
