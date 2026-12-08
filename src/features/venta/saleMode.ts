/**
 * Botón principal del ticket.
 * - Por defecto: «Enviar a caja» (registra la venta sin pago; la caja la cobra después).
 * - `VITE_COBRAR_VISIBLE=true`: vuelve a mostrar «Cobrar» con su ventana de pagos, sin cambios.
 */
export const COBRAR_VISIBLE = (import.meta.env?.VITE_COBRAR_VISIBLE as string | undefined) === 'true';

/**
 * Vender sin existencia.
 * - `VITE_VENDER_SIN_EXISTENCIA=true`: cualquier usuario vende artículos con existencia 0 o negativa
 *   (contado, Enviar a caja y crédito; los apartados siguen exigiendo existencia porque reservan mercancía).
 * - `false` o sin definir: solo los roles con el permiso `sell_without_stock`.
 */
export const VENDER_SIN_EXISTENCIA = (import.meta.env?.VITE_VENDER_SIN_EXISTENCIA as string | undefined) === 'true';
