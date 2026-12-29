import type { AxiosInstance } from 'axios';
import { norm } from '../data/seed/helpers';
import type { PedidoBody } from './pedidoBody';
import type { RecepcionBody } from './recepcionBody';
import type { CorteBody } from './corteBody';
import type { ClienteBody } from './clienteBody';
import { mapBodegas, type Bodega } from './bodegas';
import { mapPermiso } from './permisos';
import { mapGuiaLineas, mapGuias, type GuiaLinea, type GuiaTraslado } from './guias';
import type { BranchKey, Company, Customer, Modality, ProductRecord, Receivable, Turno } from '../data/types';
import { parseEquation } from '../domain/customerPricing';
import { toCents } from '../domain/money';
import { ApiError } from './errors';
import type { PagoBody } from './pagoBody';
import { mapPendiente, mapPendienteLinea, pendienteRows, type PendienteBody, type PendienteLinea, type PendienteResumen } from './pendientes';
import { mapRecientes, type RecienteVenta } from './recientes';
import type { DevolucionBody } from './devolucionBody';
import type { VentaBody } from './ventaBody';

/** Contrato del backend de desarrollo `/api/posnbr` (SQL Server del sistema actual, solo lectura). */
export interface RawProducto {
  /** Tipo de producto (p. ej. 'FPN'). */
  TIPR?: string | null;
  codigo: string; descripcion: string; publico: number; mayoreo: number; familia: string; existencia: number;
  codigosat: string; unidadsat: string; img: string; rludpr: number; ud01pr: string; ud02pr: string;
  /** Ecuación de precio para mayoreo, p. ej. "pp01ud*desimpor#1" (CHAR con relleno). */
  ECUACION?: string | null;
}
export interface RawCategoria { codigo: string; descripcion: string }
export interface RawSucursal { codigo: string; direccion: string; telefono: string; calle: string; noext: string; colonia: string; localidad: string; municipio: string; estado: string; cpostal: string }
/** Cliente del backend: los textos vienen rellenos con espacios (CHAR) y los importes en pesos. */
export interface RawCliente {
  Codigo: string; RFC: string; RazonSocial: string; Direccion?: string; Cpostal?: string;
  DiasCredito: number; CreditoTotal: number; Email?: string;
  FormaPago?: string; UsoCFDI?: string; MetodoPago?: string; RegimenFiscal?: string; Pais?: string;
  DESNAL?: number; DESIMPOR?: number; FABRICA?: number; LLAYCAM?: number; DTALLER?: number;
  /** Tipo de cliente (TALLER / PUBLICO / MAYOREO; el backend lo escribe «tipoCLiente») y % de descuento de taller. */
  tipoCLiente?: string | null; Descuento_Taller?: number | null;
  /** Lista de precios de venta del cliente (p. ej. 'TABPPP1P'). */
  LVEN?: string | null;
}

/** Oferta especial de mayoreo por producto (`ELEMENTO` = código del producto, `DM_MAY` = precio en pesos). */
export interface RawArticuloTaller { ELEMENTO?: string }
export interface RawEspecialTaller { ELEMENTO?: string; DM_TAL?: number | string; CODIGO?: string }
export interface RawEspecialPublico { ELEMENTO?: string; DM_PUB?: number | string; CODIGO?: string }
/** Precio especial (pesos → centavos) de la fila del artículo; null si no hay valor positivo. */
function especialCents<T extends { ELEMENTO?: string }>(rows: T[], code: string, field: keyof T): number | null {
  const row = rows.find((r) => (r.ELEMENTO ?? '').trim() === code) ?? rows[0];
  const pesos = Number(row?.[field]);
  return Number.isFinite(pesos) && pesos > 0 ? pesosToCents(pesos) : null;
}
export interface RawEspecialMayoreo { ELEMENTO?: string; DM_MAY?: number | string; CODIGO?: string }

/** Estado (`KOCI`) y municipio (`KOCM`, dentro de su estado) del backend; los nombres vienen rellenos con espacios. */
export interface RawEstado { KOCI: string; NOKOCI: string }
export interface RawMunicipio { KOCI: string; KOCM: string; NOKOCM: string }
/** Opción de lista desplegable: código del backend y nombre limpio. */
export interface GeoOption { code: string; name: string }
export const mapEstado = (r: RawEstado): GeoOption => ({ code: String(r.KOCI ?? '').trim(), name: String(r.NOKOCI ?? '').trim() });
export const mapMunicipio = (r: RawMunicipio): GeoOption => ({ code: String(r.KOCM ?? '').trim(), name: String(r.NOKOCM ?? '').trim() });
const sortGeo = (l: GeoOption[]) => l.filter((o) => o.code && o.name).sort((a, b) => a.name.localeCompare(b.name, 'es'));

const SERVICE_FAMILY = 'SER';

/** Pesos con decimales del backend → centavos enteros del POS. */
const pesosToCents = (v: number) => toCents(String(Number.isFinite(v) ? v : 0));

export function mapProduct(
  raw: RawProducto, companyId: string, branch: BranchKey, families: Map<string, string>
): ProductRecord {
  const code = raw.codigo.trim();
  const familyCode = raw.familia.trim();
  const name = raw.descripcion.trim();
  const stock = Math.max(0, Number(raw.existencia) || 0);
  return {
    id: code, companyId, sku: code, techCode: code, name,
    family: families.get(familyCode) ?? familyCode,
    familyCode: familyCode || undefined,
    price: pesosToCents(raw.publico),
    wholesale: pesosToCents(raw.mayoreo) || undefined,
    priceRule: parseEquation(raw.ECUACION),
    service: familyCode === SERVICE_FAMILY || undefined,
    imageUrl: /^https?:\/\//i.test((raw.img ?? '').trim()) ? raw.img.trim() : undefined,
    satKey: clean(raw.codigosat) || undefined, satUnit: clean(raw.unidadsat) || undefined,
    unit1: clean(raw.ud01pr) || undefined, unit2: clean(raw.ud02pr) || undefined,
    rludpr: Number(raw.rludpr) > 0 ? Number(raw.rludpr) : 1,
    tipr: clean(raw.TIPR) || undefined,
    nameNorm: norm(`${name} ${code}`),
    stock: { principal: 0, alterno: 0, transit: 0, [branch]: stock },
    min: 0, icon: 'i-box'
  };
}

const clean = (v?: string | null) => (v ?? '').trim();

export function mapCustomer(raw: RawClienteParcial, companyId: string): Customer {
  const days = Math.max(0, Math.round(Number(raw.DiasCredito) || 0));
  const limit = pesosToCents(raw.CreditoTotal ?? 0);
  const c: Customer = {
    id: clean(raw.Codigo), companyId, name: clean(raw.RazonSocial), rfc: clean(raw.RFC),
    creditLimit: limit > 0 ? limit : null, terms: days > 0 ? `Crédito ${days} días` : 'Contado',
    balance: 0 // el saldo lo fija la sincronización de cartera (carteraSync)
  };
  const email = clean(raw.Email), address = clean(raw.Direccion), zip = clean(raw.Cpostal).replace(/^C\.?P\.?\s*/i, '');
  const lven = clean(raw.LVEN);
  if (lven) c.priceList = lven;
  if (email) c.email = email;
  if (address) c.address = address;
  if (zip) c.zip = zip;
  const factor = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : undefined; };
  const factors = { desimpor: factor(raw.DESIMPOR), fabrica: factor(raw.FABRICA), llaycam: factor(raw.LLAYCAM) };
  if (Object.values(factors).some((v) => v !== undefined)) c.factors = factors;
  const kind = norm(clean(raw.tipoCLiente));
  c.type = kind.includes('taller') ? 'taller' : kind.includes('mayor') ? 'mayoreo' : 'publico';
  if (c.type === 'taller') c.workshopDiscount = Math.min(100, Math.max(0, Number(raw.Descuento_Taller) || 0));
  const cfdi = { use: clean(raw.UsoCFDI), regime: clean(raw.RegimenFiscal), payMethod: clean(raw.MetodoPago), payForm: clean(raw.FormaPago) };
  if (Object.values(cfdi).some(Boolean)) c.cfdi = cfdi;
  return c;
}

/** Documento con saldo del endpoint `/cartera/{kosu}`: textos CHAR con espacios, importes en pesos con ruido flotante. */
export interface RawCartera {
  TipoDoc: string; NumeroDocumento: string; CodigoCliente: string; RFC: string; RazonSocial: string;
  Femision: string; Fvencimiento: string; Importe: number; Abono: number; Saldo: number;
  /** "Credito" (mayoreo con crédito) o "Apartado". */
  TipoCredito?: string;
  /** Id del documento en el servidor; se envía en los abonos de `POST /pagos/`. */
  IDMAEEDO?: number | string | null;
}

/** `TipoCredito` del backend ("Credito" | "Apartado"); si falta o es desconocido, respaldo: clientes de apartado llevan código `APT…`. */
export function kindOf(tipoCredito: string | undefined | null, customerCode = ''): Receivable['kind'] {
  const t = norm(clean(tipoCredito));
  if (t.startsWith('apartado')) return 'layaway';
  if (t.startsWith('credito')) return 'credit';
  return /^APT/i.test(customerCode.trim()) ? 'layaway' : 'credit';
}

export function mapCartera(raw: RawCartera, companyId: string): Receivable {
  const customerId = clean(raw.CodigoCliente);
  return {
    companyId, id: clean(raw.NumeroDocumento), kind: kindOf(raw.TipoCredito, customerId), customerId, customerName: clean(raw.RazonSocial),
    rfc: clean(raw.RFC), total: pesosToCents(raw.Importe), paid: pesosToCents(raw.Abono), balance: pesosToCents(raw.Saldo),
    createdAt: clean(raw.Femision).slice(0, 10), dueDate: clean(raw.Fvencimiento).slice(0, 10) || undefined,
    ...(idmaeedo(raw.IDMAEEDO) !== undefined ? { idmaeedo: idmaeedo(raw.IDMAEEDO) } : {})
  };
}

/** `IDMAEEDO` como número si es numérico, texto limpio si no; undefined si viene vacío. */
function idmaeedo(v: unknown): number | string | undefined {
  if (typeof v === 'number') return Number.isFinite(v) ? v : undefined;
  const t = clean(v == null ? '' : String(v));
  if (!t) return undefined;
  return /^\d+$/.test(t) ? Number(t) : t;
}

/** Respuesta de `POST /auth/login`: una fila por modalidad del usuario; sin filas = credenciales incorrectas (el backend responde 200). */
export interface RawLogin { msg?: string; success?: boolean; documento?: Array<{ funcionario?: string; kofu?: string; MODALIDAD?: string }> }
/** Respuesta de `GET /modalidad/{codigo}`: sucursal, bodega, caja y siguientes folios de venta y devolución. */
export interface RawModalidad { Sucursal?: string; Bodega?: string; Caja?: string; FolioVenta?: string; FolioDevolucion?: string; FolioPendiente?: string }

export interface LoginResult { code: string; name: string; modalities: string[] }

/** Devuelve null si las credenciales no son válidas (sin filas); las modalidades repetidas o vacías se descartan. */
export function mapLogin(raw: RawLogin): LoginResult | null {
  const rows = Array.isArray(raw?.documento) ? raw.documento : [];
  if (raw?.success !== true || !rows.length) return null;
  const first = rows[0];
  const modalities = [...new Set(rows.map((r) => clean(r.MODALIDAD)).filter(Boolean))];
  return { code: clean(first.kofu), name: clean(first.funcionario) || clean(first.kofu), modalities };
}

export function mapModalidad(code: string, raw: RawModalidad): Modality {
  const m: Modality = { code, kosu: clean(raw.Sucursal), kobo: clean(raw.Bodega), register: clean(raw.Caja), saleFolio: clean(raw.FolioVenta), returnFolio: clean(raw.FolioDevolucion) };
  if (clean(raw.FolioPendiente)) m.pendingFolio = clean(raw.FolioPendiente);
  if (!m.kosu || !m.kobo || !m.register) throw new ApiError('client', `La modalidad ${code} no tiene sucursal, bodega o caja configuradas.`);
  return m;
}

/** Modalidad de la lista general (`GET /lista-modalidades/`): solo código y, si viene, descripción. */
export interface ModalidadOpcion { code: string; name?: string; kosu?: string; register?: string }

/**
 * Lista de modalidades. El backend responde `{ success, modalidades: [{ MODALIDAD, ESUCURSAL, EBODEGA, ECAJA }] }`.
 * También acepta el arreglo en la raíz o bajo otra llave (una versión anterior lo mandaba en `turnos`), y cada elemento como texto o como objeto con el código en
 * `MODALIDAD`/`modalidad`/`codigo`/`KOMO` (sin importar mayúsculas). Sin repetidos ni vacíos.
 */
export function mapListaModalidades(data: unknown): ModalidadOpcion[] {
  const d = data as Record<string, unknown> | null;
  if (d && !Array.isArray(d) && d.success === false) throw new ApiError('client', 'No se pudo obtener la lista de modalidades.', undefined, undefined, typeof d.message === 'string' ? d.message : undefined);
  const arr = Array.isArray(d) ? d
    : [d?.modalidades, d?.turnos, d?.listaModalidades, d?.lista, d?.data, d?.documento].find(Array.isArray) ?? Object.values(d ?? {}).find(Array.isArray);
  if (!Array.isArray(arr)) throw new ApiError('client', 'Respuesta inesperada del servidor.');
  const pickKey = (o: Record<string, unknown>, keys: string[]) => {
    for (const [k, v] of Object.entries(o)) if (keys.includes(k.toLowerCase()) && (typeof v === 'string' || typeof v === 'number')) return clean(String(v));
    return '';
  };
  const out = new Map<string, ModalidadOpcion>();
  for (const item of arr) {
    const code = typeof item === 'string' || typeof item === 'number' ? clean(String(item))
      : item && typeof item === 'object' ? pickKey(item as Record<string, unknown>, ['modalidad', 'codigo', 'komo', 'code']) : '';
    if (!code || out.has(code)) continue;
    const o = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const name = pickKey(o, ['descripcion', 'nombre', 'nokomo', 'name']);
    const kosu = pickKey(o, ['esucursal', 'sucursal', 'kosu']);
    const register = pickKey(o, ['ecaja', 'caja']);
    out.set(code, { code, ...(name && name !== code ? { name } : {}), ...(kosu ? { kosu } : {}), ...(register ? { register } : {}) });
  }
  return [...out.values()];
}

/**
 * % de descuento por pago en efectivo/débito (`GET /descuentoefv/`, general, no por producto). El contrato aún no está publicado, así que acepta
 * un número en la raíz o el primer valor numérico bajo una llave con «descuento»/«efv»/«porcentaje»/«valor» (sin importar mayúsculas), en el objeto,
 * en un arreglo o dentro de su primer elemento. 0 si no hay descuento; lanza con `success:false`.
 */
export function mapDescuentoEfv(data: unknown): number {
  const d = data as Record<string, unknown> | null;
  if (d && typeof d === 'object' && !Array.isArray(d) && d.success === false) throw new ApiError('client', 'No se pudo consultar el descuento por efectivo.');
  const num = (v: unknown): number | null => {
    const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v.trim()) : NaN;
    return Number.isFinite(n) ? n : null;
  };
  const find = (v: unknown, depth: number): number | null => {
    const direct = num(v);
    if (direct !== null) return direct;
    if (depth > 3 || !v || typeof v !== 'object') return null;
    if (Array.isArray(v)) return v.length ? find(v[0], depth + 1) : null;
    const entries = Object.entries(v as Record<string, unknown>);
    for (const [k, val] of entries) if (/descuento|efv|porcentaje|valor/i.test(k)) { const n = find(val, depth + 1); if (n !== null) return n; }
    for (const [k, val] of entries) if (k !== 'success' && val && typeof val === 'object') { const n = find(val, depth + 1); if (n !== null) return n; }
    return null;
  };
  const pct = find(d, 0);
  return pct !== null && pct > 0 ? Math.min(100, pct) : 0;
}

/** Respuesta de `GET /turnos/`: `{ success, turnos: [{ idTurno: "1", Turno: "TURNO 1   " }] }` (nombre CHAR con relleno). */
export interface RawTurno { idTurno?: string | number | null; Turno?: string | null }

/** Lista de turnos limpia; descarta filas sin id. Lanza si el servidor responde `success:false` o sin arreglo. */
export function mapTurnos(data: unknown): Turno[] {
  const d = data as { success?: boolean; turnos?: unknown; message?: string } | null;
  if (d?.success === false || !Array.isArray(d?.turnos)) throw new ApiError('client', 'No se pudo obtener la lista de turnos.', undefined, undefined, d?.message);
  return (d.turnos as RawTurno[])
    .map((r) => ({ id: clean(r?.idTurno == null ? '' : String(r.idTurno)), name: clean(r?.Turno) }))
    .filter((t) => t.id)
    .map((t) => ({ id: t.id, name: t.name || `Turno ${t.id}` }));
}

/** Fila de `GET /empresa` (CHAR con relleno). `APODO` = nombre comercial que se muestra en pantalla. */
export interface RawEmpresa {
  EMPRESA?: string; CALLE?: string; NUM_EXT?: string; NUM_INT?: string; COLONIA?: string; LOCALIDAD?: string; MUNICIPIO?: string; ESTADO?: string;
  CPOSTAL?: string; RAZONSOCIAL?: string; RFC?: string; REGIMEN?: string; CVEREGIMEN?: string; LOGOTIPO?: string; APODO?: string;
}

/** Nombre en pantalla mientras el endpoint no traiga `APODO`. */
export const DEFAULT_COMPANY_ALIAS = 'Bicicletas Don Nabor';

export type EmpresaData = Pick<Company, 'short' | 'legal' | 'rfc'> & Partial<Pick<Company, 'regime' | 'zip' | 'address'>>;

/**
 * Datos de la empresa real: `legal` (razón social) va en tickets, CFDI y recibos; `short` (APODO) solo en pantalla.
 * `LOGOTIPO` es una ruta del servidor, no una URL: se ignora.
 */
export function mapEmpresa(raw: RawEmpresa): EmpresaData {
  const legal = clean(raw.RAZONSOCIAL), rfc = clean(raw.RFC);
  if (!legal || !rfc) throw new ApiError('client', 'La empresa del servidor no tiene razón social o RFC.');
  const zip = clean(raw.CPOSTAL), regime = clean(raw.CVEREGIMEN);
  const street = [clean(raw.CALLE), clean(raw.NUM_EXT) && `No. ${clean(raw.NUM_EXT)}`, clean(raw.NUM_INT) && `Int. ${clean(raw.NUM_INT)}`].filter(Boolean).join(' ');
  const address = [street, clean(raw.COLONIA), zip && `C.P. ${zip}`, clean(raw.LOCALIDAD), clean(raw.ESTADO)].filter(Boolean).join(', ');
  const out: EmpresaData = { short: clean(raw.APODO) || DEFAULT_COMPANY_ALIAS, legal, rfc };
  if (regime) out.regime = regime;
  if (zip) out.zip = zip;
  if (address) out.address = address;
  return out;
}

/** Cliente (posiblemente parcial) devuelto por la consulta por código; siempre trae `Codigo`. */
export type RawClienteParcial = Partial<RawCliente> & { Codigo: string };

/** Nombres de campo que usa el backend en la consulta por código (minúsculas) → los de la lista de clientes. */
const FIELD_ALIASES: Record<string, keyof RawCliente> = {
  codigo: 'Codigo', nombre: 'RazonSocial', razonsocial: 'RazonSocial', rfc: 'RFC', direccion: 'Direccion', codigopostal: 'Cpostal', cpostal: 'Cpostal',
  usocfdi: 'UsoCFDI', regimenfiscal: 'RegimenFiscal', formapago: 'FormaPago', metodopago: 'MetodoPago', email: 'Email', pais: 'Pais',
  diascredito: 'DiasCredito', creditototal: 'CreditoTotal', desnal: 'DESNAL', desimpor: 'DESIMPOR', fabrica: 'FABRICA', llaycam: 'LLAYCAM',
  dtaller: 'DTALLER', tipocliente: 'tipoCLiente', descuento_taller: 'Descuento_Taller', lven: 'LVEN'
};

/**
 * Extrae el cliente de la respuesta por código y lo normaliza al formato de la lista: acepta `cliente` (campos en minúsculas: nombre, rfc,
 * codigopostal…), `customers[0]`, `customer`, `data` o el objeto mismo. Si no trae código se usa el solicitado; sin datos devuelve null.
 */
export function pickCliente(data: unknown, code?: string): RawClienteParcial | null {
  const d = data as Record<string, unknown> | null;
  if (!d || typeof d !== 'object') return null;
  const normalize = (v: unknown): RawClienteParcial | null => {
    const o = (Array.isArray(v) ? v[0] : v) as Record<string, unknown> | undefined;
    if (!o || typeof o !== 'object') return null;
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(o)) {
      const target = FIELD_ALIASES[k.toLowerCase()];
      if (target && val !== undefined) out[target] = val;
    }
    if (typeof out.Codigo !== 'string' && code) out.Codigo = code;
    return typeof out.Codigo === 'string' && (out.RazonSocial !== undefined || out.RFC !== undefined) ? (out as unknown as RawClienteParcial) : null;
  };
  return normalize(d.customers) ?? normalize(d.customer) ?? normalize(d.cliente) ?? normalize(d.data) ?? normalize(d);
}

const list = <T>(data: unknown): T[] => {
  if (!Array.isArray(data)) throw new ApiError('client', 'Respuesta inesperada del servidor.');
  return data as T[];
};

export interface ProductosPage { items: RawProducto[]; nextCursor: string | null }

/** Acepta el arreglo plano del backend anterior (una sola página) o `{ data, nextCursor }` del paginado. */
function parsePage(data: unknown): ProductosPage {
  if (Array.isArray(data)) return { items: data as RawProducto[], nextCursor: null };
  const d = data as { data?: unknown; nextCursor?: unknown } | null;
  if (!d || !Array.isArray(d.data)) throw new ApiError('client', 'Respuesta inesperada del servidor.');
  const next = typeof d.nextCursor === 'string' && d.nextCursor.trim() ? d.nextCursor : null;
  return { items: d.data as RawProducto[], nextCursor: next };
}

/** Campo `nudo` de la respuesta (sin importar mayúsculas), en la raíz o un nivel adentro (`data`, `venta`, `documento`…). */
export function findNudo(data: unknown, depth = 0): string | undefined {
  if (!data || typeof data !== 'object' || depth > 2) return undefined;
  const items = Array.isArray(data) ? data.slice(0, 1) : [data];
  for (const item of items) {
    if (!item || typeof item !== 'object') continue;
    for (const [k, v] of Object.entries(item)) {
      if (k.toLowerCase() === 'nudo' && (typeof v === 'string' || typeof v === 'number')) {
        const s = String(v).trim();
        if (s) return s;
      }
    }
    for (const v of Object.values(item)) {
      const found = typeof v === 'object' ? findNudo(v, depth + 1) : undefined;
      if (found) return found;
    }
  }
  return undefined;
}

const MAX_PAGES = 500; // tope de seguridad contra cursores que no avanzan

export function createPosnbr(http: AxiosInstance) {
  const seg = encodeURIComponent;
  /**
   * POST idempotente de un documento (venta, pago). El folio lo envía el POS y la `Idempotency-Key` es estable entre reintentos.
   * Éxito: `{ duplicate:false }`; si el servidor ya tenía ese folio: `{ duplicate:true }` (reenvío seguro). Cualquier otro caso lanza ApiError.
   */
  async function postDocument(path: string, what: string, body: unknown, idempotencyKey: string): Promise<{ duplicate: boolean; serverFolio?: string; serverId?: number | string; nudo?: string }> {
    let data: { success?: boolean; folio?: unknown; NumDocumento?: unknown; nudo?: unknown; IDMAEEDO?: unknown; idmaeedo?: unknown; message?: string; error?: string } | undefined;
    try {
      data = (await http.post(path, body, { headers: { 'Idempotency-Key': idempotencyKey } })).data;
    } catch (e) {
      if (e instanceof ApiError && e.kind === 'client' && e.status === 409) return { duplicate: true };
      throw e;
    }
    if (data?.success === false) {
      const text = [data.message, data.error].filter(Boolean).join(' — ');
      if (/ya existe|duplicad/i.test(text)) return { duplicate: true };
      throw new ApiError('client', `El servidor no aceptó ${what}.`, 200, undefined, text.slice(0, 300) || undefined);
    }
    const f = data?.folio ?? data?.NumDocumento ?? data?.nudo; // el folio asignado por el servidor (ventas: folio; pendientes: NumDocumento)
    // Id del documento en el servidor, si la respuesta lo trae (lo necesitan los abonos de `POST /pagos/`).
    const serverId = idmaeedo(data?.IDMAEEDO ?? data?.idmaeedo);
    // NUDO: número de documento que asigna el servidor; es el folio que se imprime en el ticket.
    const nudo = findNudo(data);
    return { duplicate: false, serverFolio: typeof f === 'string' || typeof f === 'number' ? clean(String(f)) : undefined, ...(serverId !== undefined ? { serverId } : {}), ...(nudo ? { nudo } : {}) };
  }
  return {
    async health(): Promise<boolean> {
      const { data } = await http.get('/health/');
      return data?.success === true && data?.status === 'connected';
    },
    /** Inicio de sesión: el backend no devuelve token; ambos campos son obligatorios (sin contraseña el servicio se cae). */
    login: async (usuario: string, password: string) => mapLogin((await http.post('/auth/login', { usuario, password })).data),
    async modalidad(code: string): Promise<Modality> {
      const rows = (await http.get(`/modalidad/${seg(code)}`)).data?.modalidad;
      if (!Array.isArray(rows) || !rows.length) throw new ApiError('client', `La modalidad ${code} no existe.`);
      return mapModalidad(code, rows[0] as RawModalidad);
    },
    /** Todas las modalidades, para que el usuario pueda cambiar la que trae asignada (`GET /lista-modalidades/`). */
    listaModalidades: async (): Promise<ModalidadOpcion[]> => mapListaModalidades((await http.get('/lista-modalidades/')).data),
    /** Turnos de trabajo para elegir al iniciar sesión (`GET /turnos/`). */
    turnos: async (): Promise<Turno[]> => mapTurnos((await http.get('/turnos/')).data),
    /** % de descuento por pago en efectivo/débito para la familia BICI (0 = sin descuento). */
    descuentoEfectivo: async (): Promise<number> => mapDescuentoEfv((await http.get('/descuentoefv/')).data),
    /** ¿El funcionario `kous` tiene el permiso `koop` (p. ej. ST000001)? 404 = sin permiso; red o 5xx lanzan para que quien llama decida. */
    async permiso(kous: string, koop: string): Promise<boolean> {
      try {
        return mapPermiso((await http.get(`/permisos/${seg(kous)}/${seg(koop)}`)).data, koop);
      } catch (e) {
        if ((e as { status?: number } | null)?.status === 404) return false;
        throw e;
      }
    },
    /** Todas las bodegas del sistema (`GET /bodegas/`): surtidoras posibles de un pedido. */
    async bodegas(): Promise<Bodega[]> {
      return mapBodegas(list<Record<string, unknown>>((await http.get('/bodegas/')).data?.bodegas));
    },
    /** Guías de traslado que van hacia la sucursal `kosu` (`GET /guias-traslado/:suendo`). */
    async guiasTraslado(kosu: string): Promise<GuiaTraslado[]> {
      return mapGuias(list<Record<string, unknown>>((await http.get(`/guias-traslado/${seg(kosu)}`)).data?.guias));
    },
    /** Artículos y cantidades de una guía (`GET /detalle-guia/:idmaeedo`). */
    async detalleGuia(idmaeedo: number | string): Promise<GuiaLinea[]> {
      return mapGuiaLineas(list<Record<string, unknown>>((await http.get(`/detalle-guia/${seg(String(idmaeedo))}`)).data?.detalleGuia));
    },
    async empresa(): Promise<EmpresaData> {
      const rows = (await http.get('/empresa')).data?.empresa;
      if (!Array.isArray(rows) || !rows.length) throw new ApiError('client', 'El servidor no devolvió la empresa.');
      return mapEmpresa(rows[0] as RawEmpresa);
    },
    /**
     * Un cliente por su código (se consulta en cada nota). Ruta `/cliente/{codigo}` con respaldo a `/clientes/{codigo}` si responde 404;
     * devuelve null si el backend no trae los datos del cliente (el POS usa entonces el cliente local).
     */
    async cliente(code: string): Promise<RawClienteParcial | null> {
      let data: unknown;
      try {
        data = (await http.get(`/cliente/${seg(code)}`)).data;
      } catch (e) {
        if ((e as { status?: number } | null)?.status !== 404) throw e;
        data = (await http.get(`/clientes/${seg(code)}`)).data;
      }
      return pickCliente(data, code);
    },
    /**
     * Oferta especial de mayoreo de un producto (`DM_MAY`, pesos) en centavos; null si no hay oferta.
     * Para clientes de mayoreo reemplaza el precio de la lista sin ningún cálculo.
     */
    async especialMayoreo(code: string): Promise<number | null> {
      const rows = list<RawEspecialMayoreo>((await http.get(`/especiales-mayoreo/${seg(code)}`)).data?.especialesMayoreo);
      return especialCents(rows, code, 'DM_MAY');
    },
    /**
     * Oferta especial de público de un producto (`DM_PUB`, pesos) en centavos; null si no hay oferta.
     * Para clientes de público reemplaza el precio público; mayoreo y taller no la usan.
     */
    /**
     * Precio especial de taller de un producto (`DM_TAL`, pesos) en centavos; null si no hay.
     * Para clientes de taller reemplaza el precio y anula el descuento de taller del cliente.
     */
    async especialTaller(code: string): Promise<number | null> {
      const rows = list<RawEspecialTaller>((await http.get(`/especiales-taller/${seg(code)}`)).data?.especialesTaller);
      return especialCents(rows, code, 'DM_TAL');
    },
    async especialPublico(code: string): Promise<number | null> {
      const rows = list<RawEspecialPublico>((await http.get(`/especiales-publico/${seg(code)}`)).data?.especialesPublico);
      return especialCents(rows, code, 'DM_PUB');
    },
    /** Graba una venta en `POST /ventas/` (ver `postDocument`). */
    crearVenta: (body: VentaBody, idempotencyKey: string) => postDocument('/ventas/', 'la venta', body, idempotencyKey),
    /** Graba un abono (o el anticipo de un apartado) en `POST /pagos/`; mismo manejo de duplicados y errores que `crearVenta`. */
    crearPago: (body: PagoBody, idempotencyKey: string) => postDocument('/pagos/', 'el pago', body, idempotencyKey),
    /** Graba una devolución (o cambio) en `POST /devoluciones/`; mismo manejo de duplicados y errores que `crearVenta`. */
    crearDevolucion: (body: DevolucionBody, idempotencyKey: string) => postDocument('/devoluciones/', 'la devolución', body, idempotencyKey),
    /** Graba un pedido a otra bodega en `POST /pedidos/`; mismo manejo de duplicados y errores que `crearVenta`. */
    crearPedido: (body: PedidoBody, idempotencyKey: string) => postDocument('/pedidos/', 'el pedido', body, idempotencyKey),
    /** Graba la recepción de una guía de traslado en `POST /recepciones/`; mismo manejo de duplicados y errores que `crearVenta`. */
    crearRecepcion: (body: RecepcionBody, idempotencyKey: string) => postDocument('/recepciones/', 'la recepción', body, idempotencyKey),
    /** Graba el corte Z de un turno en `POST /corte-caja/`; mismo manejo de duplicados y errores que `crearVenta`. */
    /** Alta de cliente (en línea). Un duplicado NO es éxito: lo decide quien llama. */
    crearCliente: (body: ClienteBody, idempotencyKey: string) => postDocument('/clientes/', 'el cliente', body, idempotencyKey),
    crearCorte: (body: CorteBody, idempotencyKey: string) => postDocument('/corte-caja/', 'el corte de caja', body, idempotencyKey),
    /** Ventas pendientes de la sucursal guardadas en la base de datos (`GET /ventas-pendientes/:sucursal`). */
    ventasPendientes: async (kosu: string): Promise<PendienteResumen[]> =>
      pendienteRows((await http.get(`/ventas-pendientes/${seg(kosu)}`)).data, 'kasiedo', 'ventasPendientes', 'pendientes')
        .map(mapPendiente).filter((p): p is PendienteResumen => p !== null),
    /** Ventas recientes de la sucursal (`GET /recientes/:sucursal`), agrupadas por documento; sin precios ni totales. */
    recientes: async (kosu: string): Promise<RecienteVenta[]> => mapRecientes((await http.get(`/recientes/${seg(kosu)}`)).data),
    /** Artículos de una venta pendiente (`GET /detalle-kasiedo/:idmaeedo`). */
    detallePendiente: async (idmaeedo: number | string): Promise<PendienteLinea[]> =>
      pendienteRows((await http.get(`/detalle-kasiedo/${seg(String(idmaeedo))}`)).data, 'detalleKasiedo', 'detalle', 'partidas')
        .map(mapPendienteLinea).filter((l): l is PendienteLinea => l !== null)
        .sort((a, b) => a.nulido.localeCompare(b.nulido)), // orden de captura (NULIDO); sin él, orden del servidor (sort estable)
    /** Guarda una venta pendiente en `POST /kassido/` (en desarrollo); mismo manejo de duplicados y errores que `crearVenta`. */
    guardarPendiente: (body: PendienteBody, idempotencyKey: string) => postDocument('/kassido/', 'la venta pendiente', body, idempotencyKey),
    /** ¿El artículo está en la lista de artículos con descuento de taller? (`articulosTaller` vacío = no). */
    async articuloTaller(code: string): Promise<boolean> {
      const rows = list<RawArticuloTaller>((await http.get(`/articulos-taller/${seg(code)}`)).data?.articulosTaller);
      return rows.some((r) => !r.ELEMENTO || clean(r.ELEMENTO) === code);
    },
    /** Estados (KOCI, 3 dígitos) ordenados por nombre. */
    async estados(): Promise<GeoOption[]> {
      return sortGeo(list<RawEstado>((await http.get('/estados/')).data?.estados).map(mapEstado));
    },
    /** Municipios de un estado; el backend exige el KOCI con 3 dígitos ('010'), con '10' devuelve vacío. */
    async municipios(koci: string): Promise<GeoOption[]> {
      return sortGeo(list<RawMunicipio>((await http.get(`/municipios/${seg(clean(koci).padStart(3, '0'))}`)).data?.municipio).map(mapMunicipio));
    },
    sucursales: async () => list<RawSucursal>((await http.get('/sucursales/')).data),
    categorias: async () => list<RawCategoria>((await http.get('/categorias/')).data),
    productos: async (kosu: string, kobo: string) => list<RawProducto>((await http.get(`/productos/${seg(kosu)}/${seg(kobo)}`)).data),
    /** Una página del catálogo (cursor por código). */
    async productosPage(kosu: string, kobo: string, o: { limit?: number; after?: string | null } = {}): Promise<ProductosPage> {
      const params: Record<string, string | number> = {};
      if (o.limit) params.limit = o.limit;
      if (o.after) params.after = o.after;
      return parsePage((await http.get(`/productos/${seg(kosu)}/${seg(kobo)}`, { params })).data);
    },
    /** Todo el catálogo de la sucursal/bodega, página por página; falla completo si alguna página falla. */
    async productosTodos(kosu: string, kobo: string, o: { limit?: number; onProgress?: (n: number) => void } = {}): Promise<RawProducto[]> {
      const all: RawProducto[] = [];
      let after: string | null = null;
      for (let i = 0; i < MAX_PAGES; i++) {
        const page: ProductosPage = await this.productosPage(kosu, kobo, { limit: o.limit ?? 500, after });
        all.push(...page.items);
        o.onProgress?.(all.length);
        if (!page.nextCursor || page.nextCursor === after || page.items.length === 0) return all;
        after = page.nextCursor;
      }
      throw new ApiError('client', 'El catálogo excede el máximo de páginas esperado.');
    },
    barcode: async (kosu: string, kobo: string, code: string) => list<RawProducto>((await http.get(`/barcode/${seg(kosu)}/${seg(kobo)}/${seg(code)}`)).data),
    /** Cartera (cuentas por cobrar con saldo) de la sucursal/empresa. */
    cartera: async (kosu: string) => list<RawCartera>((await http.get(`/cartera/${seg(kosu)}`)).data?.cartera),
    async clientes(o: { page?: number; limit?: number } = {}): Promise<RawCliente[]> {
      const params: Record<string, number> = {};
      if (o.page) params.page = o.page;
      if (o.limit) params.limit = o.limit;
      const { data } = await http.get('/clientes/', { params });
      return list<RawCliente>(data?.customers);
    },
    /** Todos los clientes, página por página (`page`/`limit`); se detiene con una página corta o sin códigos nuevos. */
    async clientesTodos(o: { limit?: number; onProgress?: (n: number) => void } = {}): Promise<RawCliente[]> {
      const limit = o.limit ?? 500;
      const seen = new Map<string, RawCliente>();
      for (let page = 1; page <= MAX_PAGES; page++) {
        const items = await this.clientes({ page, limit });
        const before = seen.size;
        for (const r of items) seen.set(clean(r.Codigo), r);
        o.onProgress?.(seen.size);
        if (items.length < limit || seen.size === before) return [...seen.values()];
      }
      throw new ApiError('client', 'La lista de clientes excede el máximo de páginas esperado.');
    }
  };
}

export type Posnbr = ReturnType<typeof createPosnbr>;
