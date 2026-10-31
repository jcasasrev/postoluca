import type { ComponentType } from 'react';
import { Devoluciones } from '../features/devoluciones/Devoluciones';
import { Facturacion } from '../features/facturacion/Facturacion';
import { Intercompany } from '../features/intercompany/Intercompany';
import { Inventario } from '../features/inventario/Inventario';
import { Pagos } from '../features/pagos/Pagos';
import { Reportes } from '../features/reportes/Reportes';
import { Turno } from '../features/turno/Turno';
import { Venta } from '../features/venta/Venta';
import type { ViewKey } from '../stores/ui';

function Pending({ name }: { name: string }) {
  return <p className="lede" style={{ padding: 24 }}>{name}: en construcción.</p>;
}

const stub = (name: string) => () => <Pending name={name} />;

export const VIEWS: Record<ViewKey, ComponentType> = {
  venta: Venta,
  turno: Turno,
  inventario: Inventario,
  devoluciones: Devoluciones,
  pagos: Pagos,
  reportes: Reportes,
  facturacion: Facturacion,
  intercompany: Intercompany
};
