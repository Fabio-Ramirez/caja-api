import { z } from 'zod';
import { TipoMovimiento, MetodoPago, CATEGORIAS_POR_TIPO } from '@caja/shared';

const tipoEnum = z.enum([TipoMovimiento.VENTA, TipoMovimiento.EGRESO, TipoMovimiento.EXTRACCION]);
const metodoEnum = z.enum([
  MetodoPago.EFECTIVO,
  MetodoPago.TRANSFERENCIA,
  MetodoPago.DEBITO,
  MetodoPago.CREDITO,
  MetodoPago.MERCADO_PAGO,
]);

export const movimientoCreateSchema = z
  .object({
    fecha: z.coerce.date().optional(),
    tipo: tipoEnum,
    monto: z.number().int().positive('monto debe ser entero positivo (centavos)'),
    metodoPago: metodoEnum,
    categoria: z.string().min(1),
    descripcion: z.string().max(300).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    const validas = CATEGORIAS_POR_TIPO[data.tipo];
    if (!validas.includes(data.categoria)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['categoria'],
        message: `categoría "${data.categoria}" no válida para tipo "${data.tipo}". Válidas: ${validas.join(', ')}`,
      });
    }
  });

export const movimientoUpdateSchema = z
  .object({
    fecha: z.coerce.date().optional(),
    tipo: tipoEnum.optional(),
    monto: z.number().int().positive().optional(),
    metodoPago: metodoEnum.optional(),
    categoria: z.string().min(1).optional(),
    descripcion: z.string().max(300).optional().nullable(),
  })
  .superRefine((data, ctx) => {
    if (data.tipo && data.categoria) {
      const validas = CATEGORIAS_POR_TIPO[data.tipo];
      if (!validas.includes(data.categoria)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['categoria'],
          message: `categoría "${data.categoria}" no válida para tipo "${data.tipo}"`,
        });
      }
    }
    // Si solo mandan categoria sin tipo, no podemos validar cruzado acá -> lo valida el service con el tipo existente
  });

export const movimientoQuerySchema = z.object({
  desde: z.string().optional(),
  hasta: z.string().optional(),
  tipo: z.enum([TipoMovimiento.VENTA, TipoMovimiento.EGRESO, TipoMovimiento.EXTRACCION]).optional(),
  categoria: z.string().optional(),
  cierre: z.string().optional(),
});

export type MovimientoCreateInput = z.infer<typeof movimientoCreateSchema>;
export type MovimientoUpdateInput = z.infer<typeof movimientoUpdateSchema>;
