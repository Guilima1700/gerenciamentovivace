export const statuses = [
  "Em cadastro",
  "Recebida",
  "Aguardando avaliação",
  "Aguardando orçamento",
  "Aguardando aprovação",
  "Orçamento aprovado",
  "Enviada ao ourives",
  "Em manutenção",
  "Retornou à joalheria",
  "Conferência de qualidade",
  "Disponível para retirada",
  "Entregue",
  "Cancelada",
  "Em contestação",
];
export type Option = {
  id: string;
  nome: string;
  tipo?: string;
  perfil?: string;
};
export type ServiceItem = {
  id: string;
  ordinal: number;
  description: string;
  material: string;
  initial_weight: number | null;
  condition: string;
  damage: string;
  final_weight: number | null;
  final_condition: string | null;
};
export type ServiceOrder = {
  id: string;
  number: number;
  customer: string;
  phone: string;
  customer_id: string;
  delegate_name: string | null;
  delegate_id: string | null;
  delegate_authority: string | null;
  requested: string;
  notes: string;
  due: string;
  estimate: number;
  deposit: number;
  status: string;
  version: number;
  location: string;
  custodian: string;
  transfer_to: string | null;
  transfer_location: string | null;
  transfer_state: string | null;
  created_at: string;
  received_at: string | null;
  delivered_at: string | null;
  exception_note: string | null;
};
export type Photo = {
  id: string;
  grupo: string;
  variante: "foto" | "miniatura";
  peca: string;
  fase: string;
  autor: string;
  instante: string;
  hash: string;
  expurgo: string | null;
};
export type ServiceEvent = {
  id: number;
  action: string;
  status: string;
  funcionario: string;
  entregou: string | null;
  recebeu: string;
  destino: string;
  origem: string | null;
  note: string;
  occurred_at: string;
};
export type ServiceData = {
  ordem: ServiceOrder;
  conclusao: string | null;
  pecas: ServiceItem[];
  fotos: Photo[];
  eventos: ServiceEvent[];
  eventos_total: number;
  transicoes: string[];
  bloqueios: { id: string; reason: string; justification: string }[];
  recibos: { id: string; tipo: string }[];
  equipe: Option[];
  locais: Option[];
};
export type ServiceList = {
  total: number;
  atrasadas: number;
  ourives: number;
  arquivos: { ativos: number; bytes: number; r2: number; expurgados: number };
  ordens: (Pick<
    ServiceOrder,
    "id" | "number" | "customer" | "phone" | "status" | "due"
  > & {
    responsavel: string;
    quantidade: number;
    completed_at: string | null;
  })[];
  locais: Option[];
};
export const servicePath = "/painel/manutencoes";
export const dateTime = (value: string) =>
  new Date(value).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
export const money = (value: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(
    value,
  );
