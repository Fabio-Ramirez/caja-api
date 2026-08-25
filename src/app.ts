import express from 'express';
import cors from 'cors';
import { movimientosRouter } from './routes/movimientos.routes.js';
import { cajaRouter, cierresRouter } from './routes/caja.routes.js';
import { reportesRouter } from './routes/reportes.routes.js';
import { errorHandler } from './middlewares/errorHandler.js';

export function createApp() {
  const app = express();

  app.use(cors());
  app.use(express.json());

  // Health
  app.get('/health', (_req, res) => res.json({ ok: true, data: { status: 'up' } }));

  // Rutas según spec
  app.use('/movimientos', movimientosRouter);
  app.use('/caja', cajaRouter);
  app.use('/cierres', cierresRouter);
  app.use('/reportes', reportesRouter);

  // 404
  app.use((_req, res) => {
    res.status(404).json({ ok: false, error: { message: 'Ruta no encontrada' } });
  });

  app.use(errorHandler);

  return app;
}
