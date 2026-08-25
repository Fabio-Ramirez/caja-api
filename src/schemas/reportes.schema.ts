import { z } from 'zod';

export const resumenQuerySchema = z.object({
  desde: z.string().min(1, 'desde es requerido'),
  hasta: z.string().min(1, 'hasta es requerido'),
});

export const mensualQuerySchema = z.object({
  anio: z.coerce.number().int().min(2000).max(2100),
  mes: z.coerce.number().int().min(1).max(12),
});

export const anualQuerySchema = z.object({
  anio: z.coerce.number().int().min(2000).max(2100),
});
