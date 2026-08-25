import { CierreCajaModel } from '../models/CierreCaja.js';
import { MovimientoModel } from '../models/Movimiento.js';
import {
  EstadoCierre,
  toArgentinaMidnight,
  toISODateAR,
  diasDelMes,
} from '@caja/shared';
import { notFound, badRequest } from '../utils/httpError.js';
import { calcularTotales } from '../utils/totales.js';

// ── Resumen por rango arbitrario (movimientos) ───────────────────

export async function reporteResumen(desde: string, hasta: string) {
  const d = new Date(desde);
  const h = new Date(hasta);
  if (isNaN(d.getTime()) || isNaN(h.getTime())) throw badRequest('Fechas inválidas.');
  if (d > h) throw badRequest('desde debe ser <= hasta.');

  const movimientos = await MovimientoModel.find({
    fecha: { $gte: d, $lte: h },
  }).lean();

  const t = calcularTotales(movimientos as never[]);

  return {
    desde: d.toISOString(),
    hasta: h.toISOString(),
    totalVentas: t.totalVentas,
    totalEgresos: t.totalEgresos,
    totalExtracciones: t.totalExtracciones,
    resultado: t.totalVentas - t.totalEgresos,
    porCategoria: t.porCategoria,
    porMetodoPago: t.porMetodoPago,
    cantidadMovimientos: movimientos.length,
  };
}

// ── Mensual: suma de cierres diarios ─────────────────────────────

export async function reporteMensual(anio: number, mes: number) {
  const dias = diasDelMes(anio, mes); // 1..N cada uno 03:00 UTC
  const inicioMes = dias[0]!;
  const finMes = new Date(dias[dias.length - 1]!);
  finMes.setUTCDate(finMes.getUTCDate() + 1);
  finMes.setUTCMilliseconds(finMes.getUTCMilliseconds() - 1);

  // Traer todos los cierres del mes
  const cierres = await CierreCajaModel.find({
    fecha: { $gte: inicioMes, $lte: finMes },
  }).lean();

  // Mapa fechaISO -> cierre
  const mapa = new Map<string, (typeof cierres)[number]>();
  for (const c of cierres) {
    mapa.set(toISODateAR(c.fecha as unknown as Date), c);
  }

  // Para cierres ABIERTO necesitamos totales en vivo (agregando movimientos)
  const abiertos = cierres.filter((c) => c.estado === EstadoCierre.ABIERTO);
  const vivosPorCierre = new Map<string, ReturnType<typeof calcularTotales>>();
  if (abiertos.length > 0) {
    const ids = abiertos.map((c) => c._id);
    const movs = await MovimientoModel.find({ cierre: { $in: ids } }).lean();
    const porCierre = new Map<string, typeof movs>();
    for (const m of movs) {
      const key = String((m as unknown as { cierre: unknown }).cierre);
      if (!porCierre.has(key)) porCierre.set(key, []);
      porCierre.get(key)!.push(m);
    }
    for (const c of abiertos) {
      const arr = porCierre.get(String(c._id)) ?? [];
      vivosPorCierre.set(String(c._id), calcularTotales(arr as never[]));
    }
  }

  // Construir dias[]
  const diasResp: Array<{
    fecha: string;
    totalVentas: number;
    totalEgresos: number;
    totalExtracciones: number;
    resultadoDia: number;
    diferencia: number | null;
    estado: string;
  }> = [];

  let totalVentas = 0;
  let totalEgresos = 0;
  let totalExtracciones = 0;
  const porCategoria: Record<string, number> = {};
  const porMetodoPago: Record<string, number> = {};

  let diasCerrados = 0;
  let diasAbiertos = 0;

  // Para promedio/mejor/peor: necesitamos ventas por día
  const ventasPorDia: Array<{ fecha: string; totalVentas: number }> = [];

  for (const d of dias) {
    const iso = toISODateAR(d);
    const c = mapa.get(iso);

    if (!c) {
      diasResp.push({
        fecha: iso,
        totalVentas: 0,
        totalEgresos: 0,
        totalExtracciones: 0,
        resultadoDia: 0,
        diferencia: null,
        estado: 'SIN_DATOS',
      });
      ventasPorDia.push({ fecha: iso, totalVentas: 0 });
      continue;
    }

    let tv: number, te: number, tex: number, res: number, dif: number | null;

    if (c.estado === EstadoCierre.CERRADO) {
      tv = c.totalVentas ?? 0;
      te = c.totalEgresos ?? 0;
      tex = c.totalExtracciones ?? 0;
      res = c.resultadoDia ?? tv - te;
      dif = c.diferencia ?? null;
      diasCerrados++;

      // acumular desgloses del snapshot
      if (c.totalVentasPorMetodo) {
        const m = c.totalVentasPorMetodo as unknown as Map<string, number> | Record<string, number>;
        const obj = m instanceof Map ? Object.fromEntries(m) : (m as Record<string, number>);
        for (const [k, v] of Object.entries(obj)) {
          porMetodoPago[k] = (porMetodoPago[k] ?? 0) + (v as number);
          porCategoria[k] = porCategoria[k] ?? 0; // porMetodo no va a porCategoria, solo para no confundir
        }
      }
      // ventas por método ya contado, pero para porMetodo total necesitamos también egresos/extracciones por método?
      // Para simplificar: si es CERRADO, reconstruimos porMetodo/porCategoria desde snapshot + movimientos?
      // Mejor: para CERRADO ya tenemos snapshot por categoría/metodo parcial; complementamos con query de movimientos para el día?
      // Compromiso: usamos snapshot para ventas/egresos, y para el agregado mensual sumamos esos valores directamente.
      // porCategoria mensual = suma de totalEgresosPorCategoria + ventas por categoría inferida? Nos falta ventas por categoría.
      // Para no perder info, si hay snapshot incompleto, hacemos fallback a movimientos para ese cierre.
    } else {
      // ABIERTO: usar vivos
      const vivos = vivosPorCierre.get(String(c._id));
      tv = vivos?.totalVentas ?? 0;
      te = vivos?.totalEgresos ?? 0;
      tex = vivos?.totalExtracciones ?? 0;
      res = tv - te;
      dif = null;
      diasAbiertos++;

      if (vivos) {
        for (const [k, v] of Object.entries(vivos.porCategoria)) {
          porCategoria[k] = (porCategoria[k] ?? 0) + v;
        }
        for (const [k, v] of Object.entries(vivos.porMetodoPago)) {
          porMetodoPago[k] = (porMetodoPago[k] ?? 0) + v;
        }
      }
    }

    // Para CERRADO, si no completamos porCategoria/porMetodo arriba, necesitamos traer movimientos
    // Hacemos una pasada adicional solo para cierres cerrados que no tengan desglose completo
    // Simplificación: traer movimientos de todos los cierres cerrados y acumular
    diasResp.push({
      fecha: iso,
      totalVentas: tv,
      totalEgresos: te,
      totalExtracciones: tex,
      resultadoDia: res,
      diferencia: dif,
      estado: c.estado,
    });

    totalVentas += tv;
    totalEgresos += te;
    totalExtracciones += tex;
    ventasPorDia.push({ fecha: iso, totalVentas: tv });
  }

  // Completar porCategoria/porMetodo para cierres CERRADOS trayendo movimientos
  const cerradosIds = cierres.filter((c) => c.estado === EstadoCierre.CERRADO).map((c) => c._id);
  if (cerradosIds.length > 0) {
    const movsCerrados = await MovimientoModel.find({ cierre: { $in: cerradosIds } }).lean();
    const tCerrados = calcularTotales(movsCerrados as never[]);
    // Merge: si ya teníamos algo de ABIERTO, sumar; si no, reemplazar con tCerrados
    // Pero tCerrados ya incluye todo lo cerrado, así que mezclamos correctamente:
    // Reconstruir porCategoria/porMetodo totales del mes = tCerrados + vivos de abiertos
    const porCatCerrados = tCerrados.porCategoria;
    const porMetCerrados = tCerrados.porMetodoPago;

    // Reset y recalcular combinando
    for (const k of Object.keys(porCategoria)) delete porCategoria[k];
    for (const k of Object.keys(porMetodoPago)) delete porMetodoPago[k];

    for (const [k, v] of Object.entries(porCatCerrados)) porCategoria[k] = v;
    for (const [k, v] of Object.entries(porMetCerrados)) porMetodoPago[k] = v;

    // Sumar abiertos encima
    for (const c of abiertos) {
      const vivos = vivosPorCierre.get(String(c._id));
      if (!vivos) continue;
      for (const [k, v] of Object.entries(vivos.porCategoria)) {
        porCategoria[k] = (porCategoria[k] ?? 0) + v;
      }
      for (const [k, v] of Object.entries(vivos.porMetodoPago)) {
        porMetodoPago[k] = (porMetodoPago[k] ?? 0) + v;
      }
    }
  }

  const diasTotales = dias.length;

  // promedio diario ventas: sobre días con actividad? spec dice "promedio diario de ventas" — interpretamos sobre días del mes
  const promedioDiarioVentas = diasTotales > 0 ? Math.round(totalVentas / diasTotales) : 0;

  // mejor y peor día (considerar solo días con cierre, no SIN_DATOS? incluimos todos, pero SIN_DATOS tiene 0)
  // Mejor: mayor totalVentas, peor: menor totalVentas entre días con algún movimiento o cierre? Usamos ventasPorDia completo.
  const conVentas = [...ventasPorDia].sort((a, b) => b.totalVentas - a.totalVentas);
  const mejorDia = conVentas[0] && conVentas[0].totalVentas > 0 ? conVentas[0] : null;
  const peorConCierre = [...ventasPorDia]
    .filter((d) => {
      const c = mapa.get(d.fecha);
      return !!c; // solo días con cierre
    })
    .sort((a, b) => a.totalVentas - b.totalVentas);
  const peorDia = peorConCierre[0] ?? null;

  return {
    anio,
    mes,
    dias: diasResp,
    totales: {
      totalVentas,
      totalEgresos,
      totalExtracciones,
      resultado: totalVentas - totalEgresos,
      porCategoria,
      porMetodoPago,
      promedioDiarioVentas,
      mejorDia,
      peorDia,
      diasCerrados,
      diasTotales,
      diasAbiertos,
    },
  };
}

// ── Anual ────────────────────────────────────────────────────────

export async function reporteAnual(anio: number) {
  const inicioAnio = new Date(Date.UTC(anio, 0, 1, 3, 0, 0, 0));
  const finAnio = new Date(Date.UTC(anio, 11, 31, 3, 0, 0, 0));
  finAnio.setUTCDate(finAnio.getUTCDate() + 1);
  finAnio.setUTCMilliseconds(finAnio.getUTCMilliseconds() - 1);

  const cierres = await CierreCajaModel.find({
    fecha: { $gte: inicioAnio, $lte: finAnio },
  }).lean();

  // Para cierres ABIERTO necesitamos vivos
  const abiertos = cierres.filter((c) => c.estado === EstadoCierre.ABIERTO);
  const vivosPorCierre = new Map<string, ReturnType<typeof calcularTotales>>();
  if (abiertos.length > 0) {
    const movs = await MovimientoModel.find({ cierre: { $in: abiertos.map((c) => c._id) } }).lean();
    const porCierre = new Map<string, typeof movs>();
    for (const m of movs) {
      const key = String((m as unknown as { cierre: unknown }).cierre);
      if (!porCierre.has(key)) porCierre.set(key, []);
      porCierre.get(key)!.push(m);
    }
    for (const c of abiertos) {
      const arr = porCierre.get(String(c._id)) ?? [];
      vivosPorCierre.set(String(c._id), calcularTotales(arr as never[]));
    }
  }

  // Agrupar por mes
  const porMes = new Map<number, { tv: number; te: number; tex: number; cerrados: number }>();
  for (let m = 1; m <= 12; m++) porMes.set(m, { tv: 0, te: 0, tex: 0, cerrados: 0 });

  for (const c of cierres) {
    const fecha = c.fecha as unknown as Date;
    const mes = new Date(fecha).getUTCMonth() + 1; // porque guardamos 03:00 UTC
    const acc = porMes.get(mes)!;

    if (c.estado === EstadoCierre.CERRADO) {
      acc.tv += c.totalVentas ?? 0;
      acc.te += c.totalEgresos ?? 0;
      acc.tex += c.totalExtracciones ?? 0;
      acc.cerrados += 1;
    } else {
      const vivos = vivosPorCierre.get(String(c._id));
      acc.tv += vivos?.totalVentas ?? 0;
      acc.te += vivos?.totalEgresos ?? 0;
      acc.tex += vivos?.totalExtracciones ?? 0;
      // ABIERTO no cuenta como cerrado
    }
  }

  const meses = [];
  let totalVentas = 0;
  let totalEgresos = 0;
  let totalExtracciones = 0;

  for (let m = 1; m <= 12; m++) {
    const acc = porMes.get(m)!;
    meses.push({
      mes: m,
      totalVentas: acc.tv,
      totalEgresos: acc.te,
      totalExtracciones: acc.tex,
      resultado: acc.tv - acc.te,
      diasCerrados: acc.cerrados,
    });
    totalVentas += acc.tv;
    totalEgresos += acc.te;
    totalExtracciones += acc.tex;
  }

  return {
    anio,
    meses,
    totales: {
      totalVentas,
      totalEgresos,
      totalExtracciones,
      resultado: totalVentas - totalEgresos,
    },
  };
}
