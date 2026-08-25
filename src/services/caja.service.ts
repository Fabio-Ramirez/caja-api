import { CierreCajaModel } from '../models/CierreCaja.js';
import { MovimientoModel } from '../models/Movimiento.js';
import { EstadoCierre, toArgentinaMidnight, toISODateAR, MetodoPago } from '@caja/shared';
import { HttpError, notFound, conflict, badRequest } from '../utils/httpError.js';
import { calcularTotales } from '../utils/totales.js';

// ── Helpers internos ─────────────────────────────────────────────

function hoyMidnightAR(): Date {
  return toArgentinaMidnight(new Date());
}

async function getAbierto(): Promise<InstanceType<typeof CierreCajaModel> | null> {
  return CierreCajaModel.findOne({ estado: EstadoCierre.ABIERTO });
}

async function getUltimoCierre(): Promise<InstanceType<typeof CierreCajaModel> | null> {
  return CierreCajaModel.findOne().sort({ fecha: -1 });
}

/** Auto-abre caja si no hay una abierta. Retorna el cierre ABIERTO. */
export async function asegurarCajaAbierta(): Promise<InstanceType<typeof CierreCajaModel>> {
  const abierto = await getAbierto();
  if (abierto) return abierto;

  const ultimo = await getUltimoCierre();
  const saldoInicial = ultimo?.efectivoContado ?? 0;
  const fecha = hoyMidnightAR();

  // Si ya existe un cierre para hoy (CERRADO), no auto-crear otro día duplicado
  const existenteHoy = await CierreCajaModel.findOne({ fecha });
  if (existenteHoy) {
    // Si es CERRADO, no podemos auto-abrir con misma fecha
    throw new HttpError(
      409,
      `Ya existe un cierre para hoy (${toISODateAR(fecha)}) con estado ${existenteHoy.estado}. Reabrí ese cierre o abrí mañana.`,
    );
  }

  try {
    const nuevo = await CierreCajaModel.create({
      fecha,
      estado: EstadoCierre.ABIERTO,
      saldoInicial,
      efectivoContado: null,
      totalVentas: null,
      totalEgresos: null,
      totalExtracciones: null,
      resultadoDia: null,
      efectivoEsperado: null,
      diferencia: null,
    });
    return nuevo;
  } catch (e: unknown) {
    // Carrera por índice único parcial: otro request abrió a la vez
    const err = e as { code?: number };
    if (err.code === 11000) {
      const retry = await getAbierto();
      if (retry) return retry;
    }
    throw e;
  }
}

// ── API ──────────────────────────────────────────────────────────

export async function abrirCaja(saldoInicial: number) {
  const abierto = await getAbierto();
  if (abierto) throw conflict('Ya hay una caja ABIERTA. Cerrá la actual antes de abrir otra.');

  const fecha = hoyMidnightAR();
  const existenteHoy = await CierreCajaModel.findOne({ fecha });
  if (existenteHoy) {
    throw conflict(
      `Ya existe un cierre para ${toISODateAR(fecha)} con estado ${existenteHoy.estado}. Usá reabrir si querés continuar el día.`,
    );
  }

  const cierre = await CierreCajaModel.create({
    fecha,
    estado: EstadoCierre.ABIERTO,
    saldoInicial,
  });
  return cierre;
}

export async function cerrarCaja(params: { efectivoContado: number; observaciones?: string | null }) {
  const abierto = await getAbierto();
  if (!abierto) throw notFound('No hay caja ABIERTA para cerrar.');

  const movimientos = await MovimientoModel.find({ cierre: abierto._id }).lean();
  const t = calcularTotales(movimientos as never[]);

  const efectivoEsperado =
    abierto.saldoInicial + t.ventasEfectivo - t.egresosEfectivo - t.extraccionesEfectivo;

  const resultadoDia = t.totalVentas - t.totalEgresos;
  const diferencia = params.efectivoContado - efectivoEsperado;

  abierto.efectivoContado = params.efectivoContado;
  abierto.observaciones = params.observaciones ?? null;
  abierto.estado = EstadoCierre.CERRADO;
  abierto.totalVentas = t.totalVentas;
  abierto.totalVentasPorMetodo = t.totalVentasPorMetodo as never;
  abierto.totalEgresos = t.totalEgresos;
  abierto.totalEgresosPorCategoria = t.totalEgresosPorCategoria as never;
  abierto.totalExtracciones = t.totalExtracciones;
  abierto.resultadoDia = resultadoDia;
  abierto.efectivoEsperado = efectivoEsperado;
  abierto.diferencia = diferencia;

  await abierto.save();
  return abierto;
}

export async function reabrirCaja(id: string) {
  const cierre = await CierreCajaModel.findById(id);
  if (!cierre) throw notFound('Cierre no encontrado.');
  if (cierre.estado === EstadoCierre.ABIERTO) throw badRequest('La caja ya está ABIERTA.');

  const abierto = await getAbierto();
  if (abierto) throw conflict('Ya hay otra caja ABIERTA. Cerrala antes de reabrir.');

  cierre.estado = EstadoCierre.ABIERTO;
  // Limpiar snapshot para que vuelva a calcularse en vivo
  cierre.efectivoContado = null;
  cierre.observaciones = cierre.observaciones ?? null;
  cierre.totalVentas = null;
  cierre.totalVentasPorMetodo = null as never;
  cierre.totalEgresos = null;
  cierre.totalEgresosPorCategoria = null as never;
  cierre.totalExtracciones = null;
  cierre.resultadoDia = null;
  cierre.efectivoEsperado = null;
  cierre.diferencia = null;

  await cierre.save();
  return cierre;
}

export async function getCajaActual() {
  const cierre = await getAbierto();
  if (!cierre) {
    return { cierre: null, movimientos: [], totales: null };
  }
  const movimientos = await MovimientoModel.find({ cierre: cierre._id }).sort({ fecha: -1, createdAt: -1 }).lean();
  const t = calcularTotales(movimientos as never[]);

  const efectivoEsperado =
    cierre.saldoInicial + t.ventasEfectivo - t.egresosEfectivo - t.extraccionesEfectivo;

  return {
    cierre: cierre.toJSON(),
    movimientos,
    totales: {
      totalVentas: t.totalVentas,
      totalVentasPorMetodo: t.totalVentasPorMetodo,
      totalEgresos: t.totalEgresos,
      totalEgresosPorCategoria: t.totalEgresosPorCategoria,
      totalExtracciones: t.totalExtracciones,
      resultadoDia: t.totalVentas - t.totalEgresos,
      efectivoEsperado,
    },
  };
}

export async function listarCierres(params: { desde?: string; hasta?: string }) {
  const filter: Record<string, unknown> = {};
  if (params.desde || params.hasta) {
    const f: Record<string, Date> = {};
    if (params.desde) f.$gte = toArgentinaMidnight(new Date(params.desde));
    if (params.hasta) {
      const h = toArgentinaMidnight(new Date(params.hasta));
      // incluir todo el día hasta
      const hastaFin = new Date(h);
      hastaFin.setUTCDate(hastaFin.getUTCDate() + 1);
      hastaFin.setUTCMilliseconds(hastaFin.getUTCMilliseconds() - 1);
      f.$lte = hastaFin;
    }
    filter['fecha'] = f;
  }
  return CierreCajaModel.find(filter).sort({ fecha: -1 }).lean();
}

export async function getCierreById(id: string) {
  const cierre = await CierreCajaModel.findById(id).lean();
  if (!cierre) throw notFound('Cierre no encontrado.');
  const movimientos = await MovimientoModel.find({ cierre: id }).sort({ fecha: -1 }).lean();
  return { cierre, movimientos };
}
