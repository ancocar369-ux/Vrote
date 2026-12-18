// Modelo de dominio de Vrote. Datos editables (carta, insumos, productos, mesas), registros de origen
// (órdenes, compras, mermas, cierres, ajustes, propuestas) e historial (comandos y eventos).
// Stock, reservas, estados de orden y totales NO se guardan: se calculan desde estos registros (calc.ts).

export type Role = 'salon' | 'cocina' | 'encargado';
export interface Actor {
  id: string;
  name: string;
  role: Role;
}

export type Category = 'caliente' | 'corta' | 'pasteleria' | 'bebidas';
export type Unit = 'g' | 'ml' | 'u';

export interface Supply {
  id: string;
  name: string;
  unit: Unit;
  /** Costo promedio vigente por unidad (se recalcula con cada compra). */
  unitCost: number;
  min: number;
  archived: boolean;
  version: number;
}

export interface RecipeLine {
  supplyId: string;
  qty: number;
}

export interface Dish {
  id: string;
  name: string;
  category: Category;
  price: number;
  recipe: RecipeLine[];
  archived: boolean;
  version: number;
}

export interface Product {
  id: string;
  name: string;
  unitCost: number;
  price: number;
  min: number;
  archived: boolean;
  version: number;
}

export interface Table {
  id: string;
  name: string;
  zone: 'salon' | 'patio';
}

export type ItemState = 'pedido' | 'preparacion' | 'listo' | 'entregado' | 'anulado';

/** Instantánea de lo consumido al pasar a En preparación (cantidad y costo de ese momento). */
export interface ConsumptionLine {
  supplyId: string;
  qty: number;
  unitCost: number;
}

export interface OrderItem {
  id: string;
  kind: 'plato' | 'producto';
  refId: string;
  /** Nombre y precio congelados al confirmar el ítem en la orden. */
  name: string;
  category: Category | 'almacen';
  unitPrice: number;
  state: ItemState;
  note?: string;
  addedAt: string;
  consumption?: ConsumptionLine[];
  /** Costo congelado: receta al iniciar preparación (plato) o costo del producto al entregarlo. */
  cost?: number;
  preparedAt?: string;
  readyAt?: string;
  deliveredAt?: string;
  voidedAt?: string;
  voidReason?: string;
}

export type PayMethod = 'efectivo' | 'tarjeta' | 'transferencia';
export interface Payment {
  method: PayMethod;
  amount: number;
  at: string;
  businessDate: string;
  byId: string;
}

export interface Order {
  id: string;
  kind: 'mesa' | 'llevar';
  tableId?: string;
  takeawayName?: string;
  /** Correlativo del día para llevar (vuelve a 1 cada día). */
  takeawayNumber?: number;
  businessDate: string;
  openedAt: string;
  openedById: string;
  items: OrderItem[];
  payment?: Payment;
  voidedAt?: string;
  voidReason?: string;
  version: number;
}

/** Inventario inicial contado (origen del stock antes de compras y consumos). */
export interface StockOpening {
  id: string;
  target: 'supply' | 'product';
  targetId: string;
  qty: number;
  at: string;
}

export interface Purchase {
  id: string;
  target: 'supply' | 'product';
  targetId: string;
  qty: number;
  unitPrice: number;
  supplier?: string;
  prevStock: number;
  prevCost: number;
  newCost: number;
  at: string;
  businessDate: string;
  byId: string;
}

export interface Waste {
  id: string;
  kind: 'item' | 'insumo';
  orderId?: string;
  itemId?: string;
  supplyId?: string;
  qty?: number;
  cost: number;
  reason: string;
  at: string;
  businessDate: string;
  byId: string;
}

export interface Closing {
  id: string;
  businessDate: string;
  closedAt: string;
  closedById: string;
  orderIds: string[];
  ordersCount: number;
  sales: number;
  cost: number;
  margin: number;
  waste: number;
  cashExpected: number;
  cashCounted: number;
  cashDiff: number;
}

/** Corrección autorizada de un cierre: no reescribe el cierre, se suma vinculada a él. */
export interface Adjustment {
  id: string;
  closingId: string;
  proposalId: string;
  field: 'cashCounted';
  from: number;
  to: number;
  reason: string;
  at: string;
  byId: string;
}

export type ProposalEntity = 'dish' | 'closing';
export interface Proposal {
  id: string;
  entity: ProposalEntity;
  entityId: string;
  baseVersion: number;
  changes: { price?: number; recipe?: RecipeLine[]; cashCounted?: number };
  reason: string;
  createdBy: Actor;
  createdAt: string;
  status: 'pendiente' | 'aprobada' | 'rechazada';
  decidedBy?: Actor;
  decidedAt?: string;
  decisionNote?: string;
}

export interface Command {
  id: string;
  type: CommandType;
  entity: string;
  entityId?: string;
  actor: Actor;
  at: string;
  /** Versión del registro que la persona estaba viendo (null al crear). */
  expectedRevision: number | null;
  data: Record<string, unknown>;
}

export interface CommandRecord extends Command {
  status: 'aplicado' | 'rechazado';
  fingerprint: string;
  /** Revisión del estado que produjo (solo aplicados). */
  revision?: number;
  result?: Record<string, unknown>;
  error?: string;
}

export interface DomainEvent {
  id: string;
  commandId: string;
  type: string;
  entity: string;
  entityId: string;
  from?: string;
  to?: string;
  effect: string;
  reason?: string;
  at: string;
  businessDate: string;
  /** Importes para conciliar: ventas y costo (cobro), merma. */
  amounts?: { sales?: number; cost?: number; waste?: number };
}

export type CommandType =
  | 'orden.abrir'
  | 'orden.agregar'
  | 'item.estado'
  | 'orden.cobrar'
  | 'orden.anular'
  | 'compra.registrar'
  | 'merma.insumo'
  | 'plato.guardar'
  | 'plato.archivar'
  | 'insumo.guardar'
  | 'insumo.archivar'
  | 'producto.guardar'
  | 'producto.archivar'
  | 'cierre.confirmar'
  | 'propuesta.crear'
  | 'propuesta.decidir';

export interface Entities {
  tables: Table[];
  supplies: Supply[];
  dishes: Dish[];
  products: Product[];
  orders: Order[];
  stockOpenings: StockOpening[];
  purchases: Purchase[];
  wastes: Waste[];
  closings: Closing[];
  adjustments: Adjustment[];
  proposals: Proposal[];
}

export interface StateV1 extends Entities {
  schemaVersion: 1;
}

export interface State extends Entities {
  schemaVersion: 2;
  revision: number;
  events: DomainEvent[];
  commands: CommandRecord[];
}
