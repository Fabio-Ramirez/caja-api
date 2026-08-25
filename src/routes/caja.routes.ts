import { Router } from 'express';
import { validateBody, validateQuery } from '../middlewares/validate.js';
import { abrirCajaSchema, cerrarCajaSchema, cierresQuerySchema } from '../schemas/caja.schema.js';
import * as CajaService from '../services/caja.service.js';

export const cajaRouter = Router();
export const cierresRouter = Router();

// GET /caja/actual
cajaRouter.get('/actual', async (_req, res, next) => {
  try {
    const data = await CajaService.getCajaActual();
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

// POST /caja/abrir
cajaRouter.post('/abrir', validateBody(abrirCajaSchema), async (req, res, next) => {
  try {
    const data = await CajaService.abrirCaja(req.body.saldoInicial);
    res.status(201).json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

// POST /caja/cerrar
cajaRouter.post('/cerrar', validateBody(cerrarCajaSchema), async (req, res, next) => {
  try {
    const data = await CajaService.cerrarCaja(req.body);
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

// POST /caja/:id/reabrir
cajaRouter.post('/:id/reabrir', async (req, res, next) => {
  try {
    const data = await CajaService.reabrirCaja(req.params.id as string);
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

// GET /cierres?desde=&hasta=
cierresRouter.get('/', validateQuery(cierresQuerySchema), async (req, res, next) => {
  try {
    const data = await CajaService.listarCierres(req.query as never);
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

// GET /cierres/:id
cierresRouter.get('/:id', async (req, res, next) => {
  try {
    const data = await CajaService.getCierreById(req.params.id as string);
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});
