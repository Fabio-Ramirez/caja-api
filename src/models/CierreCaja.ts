import mongoose, { Schema, type InferSchemaType, type HydratedDocument } from 'mongoose';
import { EstadoCierre } from '@caja/shared';

// ── Sub-helpers para Map → Object storage ────────────────────────
// Guardamos totales por método/categoría como Map<String, Number> en Mongo
// pero se serializan como objeto plano.

const cierreSchema = new Schema(
  {
    fecha: {
      type: Date,
      required: true,
      // Normalizar a 00:00 ART (03:00 UTC) antes de validar
      // La normalización real la hace el service; acá solo validamos que sea fecha válida
    },
    estado: {
      type: String,
      enum: Object.values(EstadoCierre),
      required: true,
      default: EstadoCierre.ABIERTO,
    },
    saldoInicial: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'saldoInicial debe ser entero (centavos)',
      },
    },
    efectivoContado: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null) => v === null || (Number.isInteger(v) && v >= 0),
        message: 'efectivoContado debe ser entero >= 0 o null',
      },
    },
    observaciones: {
      type: String,
      trim: true,
      maxlength: 500,
      default: null,
    },

    // ── Snapshot al cerrar (null mientras ABIERTO) ──────────────
    totalVentas: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null) => v === null || (Number.isInteger(v) && v >= 0),
        message: 'totalVentas debe ser entero >=0 o null',
      },
    },
    totalVentasPorMetodo: {
      type: Map,
      of: Number,
      default: null,
    },
    totalEgresos: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null) => v === null || (Number.isInteger(v) && v >= 0),
        message: 'totalEgresos debe ser entero >=0 o null',
      },
    },
    totalEgresosPorCategoria: {
      type: Map,
      of: Number,
      default: null,
    },
    totalExtracciones: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null) => v === null || (Number.isInteger(v) && v >= 0),
        message: 'totalExtracciones debe ser entero >=0 o null',
      },
    },
    resultadoDia: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null) => v === null || Number.isInteger(v),
        message: 'resultadoDia debe ser entero o null',
      },
    },
    efectivoEsperado: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null) => v === null || Number.isInteger(v),
        message: 'efectivoEsperado debe ser entero o null',
      },
    },
    diferencia: {
      type: Number,
      default: null,
      validate: {
        validator: (v: number | null) => v === null || Number.isInteger(v),
        message: 'diferencia debe ser entero o null',
      },
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret: Record<string, unknown>) {
        // Convertir Maps a objetos planos para la API
        if (ret['totalVentasPorMetodo'] instanceof Map) {
          ret['totalVentasPorMetodo'] = Object.fromEntries(ret['totalVentasPorMetodo'] as Map<string, number>);
        }
        if (ret['totalEgresosPorCategoria'] instanceof Map) {
          ret['totalEgresosPorCategoria'] = Object.fromEntries(
            ret['totalEgresosPorCategoria'] as Map<string, number>,
          );
        }
        ret['id'] = ret['_id'];
        return ret;
      },
    },
    toObject: { virtuals: true },
  },
);

// ── Índices ──────────────────────────────────────────────────────

// Un día = un cierre (fecha única, normalizada a 00:00 ART)
cierreSchema.index({ fecha: 1 }, { unique: true });

// Solo puede haber un ABIERTO a la vez (índice parcial único)
cierreSchema.index(
  { estado: 1 },
  {
    unique: true,
    partialFilterExpression: { estado: EstadoCierre.ABIERTO },
  },
);

export type CierreCajaDoc = HydratedDocument<InferSchemaType<typeof cierreSchema>>;

export const CierreCajaModel = mongoose.model('CierreCaja', cierreSchema);
