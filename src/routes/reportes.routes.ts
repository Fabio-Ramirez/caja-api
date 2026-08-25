import { Router } from 'express';
import { validateQuery } from '../middlewares/validate.js';
import {
  resumenQuerySchema,
  mensualQuerySchema,
  anualQuerySchema,
} from '../schemas/reportes.schema.js';
import * as ReportesService from '../services/reportes.service.js';

export const reportesRouter = Router();

// GET /reportes/resumen?desde=&hasta=
reportesRouter.get('/resumen', validateQuery(resumenQuerySchema), async (req, res, next) => {
  try {
    const { desde, hasta } = req.query as { desde: string; hasta: string };
    const data = await ReportesService.reporteResumen(desde, hasta);
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

// GET /reportes/mensual?anio=&mes=
reportesRouter.get('/mensual', validateQuery(mensualQuerySchema), async (req, res, next) => {
  try {
    const { anio, mes } = req.query as unknown as { anio: number; mes: number };
    const data = await ReportesService.reporteMensual(Number(anio), Number(mes));
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});

// GET /reportes/anual?anio=
reportesRouter.get('/anual', validateQuery(anualQuerySchema), async (req, res, next) => {
  try {
    const { anio } = req.query as unknown as { anio: number };
    const data = await ReportesService.reporteAnual(Number(anio));
    res.json({ ok: true, data });
  } catch (e) {
    next(e);
  }
});
