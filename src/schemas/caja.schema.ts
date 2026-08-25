import { z } from 'zod';

export const abrirCajaSchema = z.object({
  saldoInicial: z.number().int().min(0, 'saldoInicial debe ser entero >=0 (centavos)'),
});

export const cerrarCajaSchema = z.object({
  efectivoContado: z.number().int().min(0, 'efectivoContado debe ser entero >=0 (centavos)'),
  observaciones: z.string().max(500).optional().nullable(),
});

export const cierresQuerySchema = z.object({
  desde: z.string().optional(),
  hasta: z.string().optional(),
});
