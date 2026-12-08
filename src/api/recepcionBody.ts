import { nulido, type VentaContext } from './ventaBody';

/**
 * Cuerpo de `POST /recepciones/` (contrato SUPUESTO: se ajusta cuando se conozca el del backend; todo el mapeo vive aquí).
 * Recepción de una guía de traslado: solo viajan las partidas con cantidad recibida > 0 (las que no llegaron se omiten;
 * `estado` y `nota` indican los faltantes). Si nada llegó, `partidas` va vacío.
 */
export interface RecepcionBody {
  folio: string; fecha: string; sucursal: string; bodega: string; caja: string; modalidad: string; cajero: string; kofu: string;
  tipo: 'RECEPCION'; tipodoc: 'RECEPCION';
  guia: { idmaeedo: number; numdocumento: string; fecha: string };
  /** La guía solo informa la sucursal que surtió. */
  bodegaorigen: { sucursal: string };
  bodegadestino: { sucursal: string; bodega: string };
  estado: 'COMPLETA' | 'PARCIAL' | 'SIN_RECIBIR';
  nota: string;
  partidas: Array<{ nulido: string; idmaeddo: number; codigo: string; descripcion: string; unidad: string; cantidadguia: number; cantidadrecibida: number; diferencia: number }>;
}

export interface RecepcionInput {
  folio: string; receivedAt: string; idmaeedo: number; guiaFolio: string; guiaFecha: string; origenSucursal: string;
  estado: 'completa' | 'parcial' | 'sin_recibir'; note: string;
  lines: Array<{ idmaeddo: number; codigo: string; descripcion: string; unidad: string; esperada: number; recibida: number }>;
}

const ESTADO = { completa: 'COMPLETA', parcial: 'PARCIAL', sin_recibir: 'SIN_RECIBIR' } as const;
const r3 = (n: number) => Math.round(n * 1000) / 1000;

export function recepcionBody(r: RecepcionInput, ctx: VentaContext): RecepcionBody {
  return {
    folio: r.folio, fecha: r.receivedAt, sucursal: ctx.kosu, bodega: ctx.kobo, caja: ctx.caja, modalidad: ctx.modalidad, cajero: ctx.cajero, kofu: ctx.kofu,
    tipo: 'RECEPCION', tipodoc: 'RECEPCION',
    guia: { idmaeedo: r.idmaeedo, numdocumento: r.guiaFolio, fecha: r.guiaFecha },
    bodegaorigen: { sucursal: r.origenSucursal }, bodegadestino: { sucursal: ctx.kosu, bodega: ctx.kobo },
    estado: ESTADO[r.estado], nota: r.note,
    partidas: r.lines.filter((l) => l.recibida > 0).map((l, i) => ({
      nulido: nulido(i), idmaeddo: l.idmaeddo, codigo: l.codigo, descripcion: l.descripcion, unidad: l.unidad,
      cantidadguia: l.esperada, cantidadrecibida: l.recibida, diferencia: r3(l.esperada - l.recibida)
    }))
  };
}
