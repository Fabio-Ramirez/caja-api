import { Router } from 'express';
import { validateBody, validateQuery } from '../middlewares/validate.js';
import {
  movimientoCreateSchema,
  movimientoUpdateSchema,
  movimientoQuerySchema,
} from '../schemas/movimiento.schema.js';
import * as MovService from '../services/movimiento.service.js';

export const movimientosRouter = Router();

movimientosRouter.get('/', validateQuery(movimientoQuerySchema), async (req, res, next) => {
  try {
    const data = await MovService.listarMovimientos(req.query as never);
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

movimientosRouter.post('/', validateBody(movimientoCreateSchema), async (req, res, next) => {
  try {
    const data = await MovService.crearMovimiento(req.body);
    res.status(201).json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

movimientosRouter.patch('/:id', validateBody(movimientoUpdateSchema), async (req, res, next) => {
  try {
    const id = req.params.id as string;
    const data = await MovService.actualizarMovimiento(id, req.body);
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

movimientosRouter.delete('/:id', async (req, res, next) => {
  try {
    const id = req.params.id as string;
    const data = await MovService.eliminarMovimiento(id);
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});
