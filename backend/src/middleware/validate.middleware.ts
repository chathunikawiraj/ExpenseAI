import type { RequestHandler } from 'express';
import { z } from 'zod';

export const validateBody = (schema: z.ZodType): RequestHandler => (req, res, next) => {
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation failed.',
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  req.body = parsed.data;
  next();
};

export const validateQuery = (schema: z.ZodType): RequestHandler => (req, res, next) => {
  const parsed = schema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation failed.',
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }
  req.query = parsed.data as never;
  next();
};

export const validateParams = (schema: z.ZodType): RequestHandler => (req, res, next) => {
  const parsed = schema.safeParse(req.params);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation failed.',
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }
  req.params = parsed.data as never;
  next();
};
