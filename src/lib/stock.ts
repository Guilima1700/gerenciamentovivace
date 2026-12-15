export const movements = [
  "Venda",
  "Reserva",
  "Transferência",
  "Troca",
  "Devolução",
  "Envio para manutenção",
  "Retorno de manutenção",
  "Consignação",
  "Demonstração externa",
  "Perda",
  "Avaria",
];
export const states = [
  "Disponível",
  "Reservada",
  "Vendida",
  "Avariada",
  "Perdida",
  "Ausente",
  "Em manutenção",
  "Em entrega",
  "Consignada",
  "Em demonstração",
];
export const fields: Record<string, string> = {
  descricao: "Descrição",
  categoria: "Categoria",
  subcategoria: "Subcategoria",
  colecao: "Coleção",
  marca: "Marca",
  material: "Material",
  quilates: "Teor ou quilates",
  peso: "Peso (g)",
  tamanho: "Tamanho",
  pedras: "Pedras e características",
  custo: "Custo (R$)",
  preco: "Preço de venda (R$)",
  fornecedor: "Fornecedor",
  certificado: "Certificado",
  garantia: "Garantia",
};
export type Location = { id: string; label: string; kind: string };
export type Product = {
  id: string;
  sku: string;
  name: string;
  details: Record<string, string>;
};
export type Piece = Product & {
  service_order?: string | null;
  reference: string;
  product: string;
  owner_name: string | null;
  entered: string;
  state: string;
  location_id: string;
  sequence_no: number;
  custodian_id: string;
};
export type EventRow = {
  delivery_id?: string;
  recipient?: string;
  id: string;
  piece_id: string;
  reference: string;
  movement: string;
  state: string;
  origin: string;
  location_id: string;
  reason: string;
  actor_id: string | null;
  approved_by: string;
  custodian_id: string | null;
  occurred_at: string;
  order_ref: string;
};
export type Base = {
  modelsTotal: number;
  locations: Location[];
  products: Product[];
  staff: { id: string; name: string }[];
};
export type StockData = {
  rows: Piece[];
  total: number;
  available: number;
  clients: number;
};
export type Moves = {
  pendingTotal: number;
  rows: EventRow[];
  total: number;
  pending: { id: string; author: string; payload: Record<string, string> }[];
};
export type Counts = {
  selected: Counts["counts"][number] | null;
  countTotal: number;
  total: number;
  counts: {
    id: string;
    label: string;
    blind: boolean;
    status: string;
    author: string;
    closed_by: string | null;
  }[];
  lines: {
    piece: string;
    reference: string;
    expected: string | null;
    observed: string | null;
    adjusted: boolean;
    counter: string | null;
  }[];
};
