import { MetodoPago, TipoMovimiento } from '@caja/shared';

export interface MovimientoPlain {
  tipo: string;
  monto: number;
  metodoPago: string;
  categoria: string;
}

export interface TotalesCalculados {
  totalVentas: number;
  totalVentasPorMetodo: Record<string, number>;
  totalEgresos: number;
  totalEgresosPorCategoria: Record<string, number>;
  totalExtracciones: number;
  ventasEfectivo: number;
  egresosEfectivo: number;
  extraccionesEfectivo: number;
  porCategoria: Record<string, number>; // todos los tipos (para reportes)
  porMetodoPago: Record<string, number>; // todos los tipos agrupados por método
}

export function calcularTotales(movimientos: MovimientoPlain[]): TotalesCalculados {
  let totalVentas = 0;
  const totalVentasPorMetodo: Record<string, number> = {};
  let totalEgresos = 0;
  const totalEgresosPorCategoria: Record<string, number> = {};
  let totalExtracciones = 0;

  let ventasEfectivo = 0;
  let egresosEfectivo = 0;
  let extraccionesEfectivo = 0;

  const porCategoria: Record<string, number> = {};
  const porMetodoPago: Record<string, number> = {};

  for (const m of movimientos) {
    porCategoria[m.categoria] = (porCategoria[m.categoria] ?? 0) + m.monto;
    porMetodoPago[m.metodoPago] = (porMetodoPago[m.metodoPago] ?? 0) + m.monto;

    if (m.tipo === TipoMovimiento.VENTA) {
      totalVentas += m.monto;
      totalVentasPorMetodo[m.metodoPago] = (totalVentasPorMetodo[m.metodoPago] ?? 0) + m.monto;
      if (m.metodoPago === MetodoPago.EFECTIVO) ventasEfectivo += m.monto;
    } else if (m.tipo === TipoMovimiento.EGRESO) {
      totalEgresos += m.monto;
      totalEgresosPorCategoria[m.categoria] = (totalEgresosPorCategoria[m.categoria] ?? 0) + m.monto;
      if (m.metodoPago === MetodoPago.EFECTIVO) egresosEfectivo += m.monto;
    } else if (m.tipo === TipoMovimiento.EXTRACCION) {
      totalExtracciones += m.monto;
      if (m.metodoPago === MetodoPago.EFECTIVO) extraccionesEfectivo += m.monto;
      // EXTRACCION no va a porCategoria de egresos, pero sí a porCategoria general ya contado arriba
    }
  }

  return {
    totalVentas,
    totalVentasPorMetodo,
    totalEgresos,
    totalEgresosPorCategoria,
    totalExtracciones,
    ventasEfectivo,
    egresosEfectivo,
    extraccionesEfectivo,
    porCategoria,
    porMetodoPago,
  };
}
