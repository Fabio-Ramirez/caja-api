import type { Request, Response, NextFunction } from 'express';
import { ZodError } from 'zod';
import { HttpError } from '../utils/httpError.js';
import mongoose from 'mongoose';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  // Zod
  if (err instanceof ZodError) {
    res.status(400).json({
      ok: false,
      error: { message: 'Error de validación', details: err.flatten() },
    });
    return;
  }

  // HttpError
  if (err instanceof HttpError) {
    res.status(err.statusCode).json({
      ok: false,
      error: { message: err.message, details: err.details },
    });
    return;
  }

  // Duplicate key (unique indexes)
  if ((err as { code?: number })?.code === 11000) {
    const e = err as { code?: number; keyValue?: unknown };
    res.status(409).json({
      ok: false,
      error: { message: 'Conflicto: recurso duplicado', details: e.keyValue },
    });
    return;
  }

  // Mongoose validation
  if (err instanceof mongoose.Error.ValidationError) {
    res.status(400).json({
      ok: false,
      error: { message: err.message, details: err.errors },
    });
    return;
  }

  console.error('[error]', err);
  res.status(500).json({
    ok: false,
    error: { message: 'Error interno del servidor' },
  });
}
