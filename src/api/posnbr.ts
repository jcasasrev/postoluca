import type { AxiosInstance } from 'axios';
import { norm } from '../data/seed/helpers';
import type { BranchKey, Customer, ProductRecord } from '../data/types';
import { toCents } from '../domain/money';
import { ApiError } from './errors';

/** Contrato del backend de desarrollo `/api/posnbr` (SQL Server del sistema actual, solo lectura). */
export interface RawProducto {
  codigo: string; descripcion: string; publico: number; mayoreo: number; familia: string; existencia: number;
  codigosat: string; unidadsat: string; img: string; rludpr: number; ud01pr: string; ud02pr: string;
}
export interface RawCategoria { codigo: string; descripcion: string }
export interface RawSucursal { codigo: string; direccion: string; telefono: string; calle: string; noext: string; colonia: string; localidad: string; municipio: string; estado: string; cpostal: string }
export interface RawCliente { nombre: string; rfc: string; telefono?: string; email?: string; codigopostal?: string; direccion?: string; usocfdi?: string }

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
    price: pesosToCents(raw.publico),
    service: familyCode === SERVICE_FAMILY || undefined,
    nameNorm: norm(`${name} ${code}`),
    stock: { principal: 0, alterno: 0, transit: 0, [branch]: stock },
    min: 0, icon: 'i-box'
  };
}

export function mapCustomer(raw: RawCliente, companyId: string): Customer {
  const name = raw.nombre.trim();
  const rfc = (raw.rfc ?? '').trim();
  return {
    id: `${rfc}|${name}`, companyId, name, rfc, phone: raw.telefono?.trim() || undefined,
    creditLimit: null, terms: 'Contado', balance: 0
  };
}

const list = <T>(data: unknown): T[] => {
  if (!Array.isArray(data)) throw new ApiError('client', 'Respuesta inesperada del servidor.');
  return data as T[];
};

export function createPosnbr(http: AxiosInstance) {
  const seg = encodeURIComponent;
  return {
    async health(): Promise<boolean> {
      const { data } = await http.get('/health/');
      return data?.success === true && data?.status === 'connected';
    },
    sucursales: async () => list<RawSucursal>((await http.get('/sucursales/')).data),
    categorias: async () => list<RawCategoria>((await http.get('/categorias/')).data),
    productos: async (kosu: string, kobo: string) => list<RawProducto>((await http.get(`/productos/${seg(kosu)}/${seg(kobo)}`)).data),
    barcode: async (kosu: string, kobo: string, code: string) => list<RawProducto>((await http.get(`/barcode/${seg(kosu)}/${seg(kobo)}/${seg(code)}`)).data),
    async clientes(): Promise<RawCliente[]> {
      const { data } = await http.get('/clientes/');
      return list<RawCliente>(data?.customers);
    }
  };
}

export type Posnbr = ReturnType<typeof createPosnbr>;
