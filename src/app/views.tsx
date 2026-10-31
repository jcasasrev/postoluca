import type { ComponentType } from 'react';
import type { ViewKey } from '../stores/ui';

function Pending({ name }: { name: string }) {
  return <p className="lede" style={{ padding: 24 }}>{name}: en construcción.</p>;
}

const stub = (name: string) => () => <Pending name={name} />;

export const VIEWS: Record<ViewKey, ComponentType> = {
  venta: stub('Venta'),
  turno: stub('Turno y caja'),
  inventario: stub('Inventario'),
  devoluciones: stub('Devoluciones'),
  pagos: stub('Pagos y cobranza'),
  reportes: stub('Reportes'),
  facturacion: stub('Facturación'),
  intercompany: stub('Intercompany')
};
