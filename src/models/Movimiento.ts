import mongoose, { Schema, type InferSchemaType, type HydratedDocument } from 'mongoose';
import {
  TipoMovimiento,
  MetodoPago,
  CATEGORIAS_POR_TIPO,
} from '@caja/shared';

const movimientoSchema = new Schema(
  {
    fecha: {
      type: Date,
      default: () => new Date(),
      required: true,
    },
    tipo: {
      type: String,
      enum: Object.values(TipoMovimiento),
      required: true,
    },
    monto: {
      type: Number,
      required: true,
      min: [1, 'monto debe ser > 0'],
      validate: {
        validator: Number.isInteger,
        message: 'monto debe ser entero (centavos)',
      },
    },
    metodoPago: {
      type: String,
      enum: Object.values(MetodoPago),
      required: true,
    },
    categoria: {
      type: String,
      required: true,
      trim: true,
    },
    descripcion: {
      type: String,
      trim: true,
      maxlength: 300,
      default: null,
    },
    cierre: {
      type: Schema.Types.ObjectId,
      ref: 'CierreCaja',
      required: true,
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(_doc, ret: Record<string, unknown>) {
        ret['id'] = ret['_id'];
        return ret;
      },
    },
    toObject: { virtuals: true },
  },
);

// ── Validación cruzada: categoría debe pertenecer al tipo ────────
movimientoSchema.pre('validate', function (next) {
  const tipo = this.get('tipo') as string;
  const categoria = this.get('categoria') as string;

  if (tipo && categoria) {
    const validas = CATEGORIAS_POR_TIPO[tipo as keyof typeof CATEGORIAS_POR_TIPO];
    if (validas && !validas.includes(categoria)) {
      this.invalidate(
        'categoria',
        `categoría "${categoria}" no válida para tipo "${tipo}". Válidas: ${validas.join(', ')}`,
      );
    }
  }
  next();
});

// Índices útiles para queries del reporte
movimientoSchema.index({ cierre: 1, fecha: -1 });
movimientoSchema.index({ tipo: 1 });
movimientoSchema.index({ categoria: 1 });
movimientoSchema.index({ fecha: 1 });

export type MovimientoDoc = HydratedDocument<InferSchemaType<typeof movimientoSchema>>;

export const MovimientoModel = mongoose.model('Movimiento', movimientoSchema);
