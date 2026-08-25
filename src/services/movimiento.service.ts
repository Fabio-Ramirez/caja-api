import { MovimientoModel } from '../models/Movimiento.js';
import { CierreCajaModel } from '../models/CierreCaja.js';
import { EstadoCierre, CATEGORIAS_POR_TIPO } from '@caja/shared';
import { HttpError, notFound, badRequest } from '../utils/httpError.js';
import { asegurarCajaAbierta } from './caja.service.js';
import type { MovimientoCreateInput, MovimientoUpdateInput } from '../schemas/movimiento.schema.js';

export async function listarMovimientos(params: {
  desde?: string;
  hasta?: string;
  tipo?: string;
  categoria?: string;
  cierre?: string;
}) {
  const filter: Record<string, unknown> = {};

  if (params.desde || params.hasta) {
    const f: Record<string, Date> = {};
    if (params.desde) f.$gte = new Date(params.desde);
    if (params.hasta) f.$lte = new Date(params.hasta);
    filter['fecha'] = f;
  }
  if (params.tipo) filter['tipo'] = params.tipo;
  if (params.categoria) filter['categoria'] = params.categoria;
  if (params.cierre) filter['cierre'] = params.cierre;

  return MovimientoModel.find(filter).sort({ fecha: -1, createdAt: -1 }).lean();
}

export async function crearMovimiento(input: MovimientoCreateInput) {
  // Regla 2: auto-abrir si no hay caja
  const cierre = await asegurarCajaAbierta();

  if (cierre.estado !== EstadoCierre.ABIERTO) {
    throw new HttpError(409, 'La caja está CERRADA. Reabrí la caja antes de cargar movimientos.');
  }

  const doc = await MovimientoModel.create({
    fecha: input.fecha ?? new Date(),
    tipo: input.tipo,
    monto: input.monto,
    metodoPago: input.metodoPago,
    categoria: input.categoria,
    descripcion: input.descripcion ?? null,
    cierre: cierre._id,
  });

  return doc;
}

export async function actualizarMovimiento(id: string, input: MovimientoUpdateInput) {
  const mov = await MovimientoModel.findById(id);
  if (!mov) throw notFound('Movimiento no encontrado.');

  const cierre = await CierreCajaModel.findById(mov.cierre);
  if (!cierre) throw notFound('Cierre asociado no encontrado.');
  if (cierre.estado === EstadoCierre.CERRADO) {
    throw new HttpError(409, 'No se puede editar un movimiento de una caja CERRADA. Reabrí la caja primero.');
  }

  // Validación cruzada si cambia solo categoría o solo tipo
  const tipoFinal = (input.tipo ?? mov.tipo) as string;
  const categoriaFinal = (input.categoria ?? mov.categoria) as string;
  const validas = CATEGORIAS_POR_TIPO[tipoFinal as keyof typeof CATEGORIAS_POR_TIPO];
  if (validas && !validas.includes(categoriaFinal)) {
    throw badRequest(
      `categoría "${categoriaFinal}" no válida para tipo "${tipoFinal}". Válidas: ${validas.join(', ')}`,
    );
  }

  if (input.fecha !== undefined) mov.fecha = input.fecha;
  if (input.tipo !== undefined) mov.tipo = input.tipo as never;
  if (input.monto !== undefined) mov.monto = input.monto;
  if (input.metodoPago !== undefined) mov.metodoPago = input.metodoPago as never;
  if (input.categoria !== undefined) mov.categoria = input.categoria;
  if (input.descripcion !== undefined) mov.descripcion = (input.descripcion ?? null) as never;

  await mov.save();
  return mov;
}

export async function eliminarMovimiento(id: string) {
  const mov = await MovimientoModel.findById(id);
  if (!mov) throw notFound('Movimiento no encontrado.');

  const cierre = await CierreCajaModel.findById(mov.cierre);
  if (!cierre) throw notFound('Cierre asociado no encontrado.');
  if (cierre.estado === EstadoCierre.CERRADO) {
    throw new HttpError(409, 'No se puede eliminar un movimiento de una caja CERRADA. Reabrí la caja primero.');
  }

  await mov.deleteOne();
  return { ok: true };
}
