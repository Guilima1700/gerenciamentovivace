export const deliveryPath = "/painel/entregas";
export type Person = { id: string; nome: string; liberado?: boolean };
export type Courier = {
  id: string;
  phone: string;
  document: string;
  company: string;
  active: boolean;
  authorized: boolean;
  version: number;
};
export type DeliveryList = {
  total: number;
  pendentes: number;
  andamento: number;
  concluidas: number;
  atrasadas: number;
  transporte?: { quantidade: number; valor: number };
  lista: {
    id: string;
    number: number;
    customer: string;
    status: string;
    due: string;
    late: boolean;
  }[];
  ocorrencias?: {
    id: number;
    delivery: string;
    number: number;
    at: string;
    tipo: string;
    nota: string;
  }[];
  equipe?: Person[];
  motoboys?: Person[];
  cadastros?: Courier[];
  politica?: { threshold: number; version: number; email_enabled: boolean };
};
export type DeliveryItem = { id: string; codigo: string; situacao: string };
export type DeliveryEvent = {
  id: number;
  kind: string;
  at: string;
  nome: string;
  dados: Record<string, unknown>;
};
export type Delivery = {
  id: string;
  number: number;
  customer: string;
  phone: string;
  address: Record<string, string>;
  due: string;
  status: string;
  seal: string;
  version: number;
  courier: string;
  motoboy: string;
  pecas: DeliveryItem[];
  eventos: DeliveryEvent[];
  eventos_total: number;
  fotos: { id: string; instante: string; expurgo: string | null }[];
  total?: number;
  pagamento?: string;
  venda?: string;
  eventPage?: number;
  investigacao?: boolean;
  solicitante?: string;
  vendedor?: string;
  observacoes?: string;
  risco?: boolean;
  aprovador?: string;
  canal?: boolean;
  locais?: Person[];
};
export const deliveryEvents: Record<string, string> = {
  solicitada: "Solicitação",
  endereco: "Revisão do destino",
  aprovar: "Destino e expedição autorizados",
  aceitar: "Comprovante de recebimento pelo motoboy",
  saida: "Saída física",
  foto: "Fotografia registrada",
  tentativa: "Confirmação solicitada ao destinatário",
  recebimento_cliente: "Comprovante de entrega ao cliente",
  ocorrencia: "Ocorrência em rota",
  cancelar: "Cancelamento e conferência solicitados",
  conferir: "Conferência física do retorno",
  contestar: "Contestação aberta",
  resolver: "Conclusão da apuração",
};
export function addressText(a: Record<string, string>) {
  return [
    a.logradouro,
    a.numero,
    a.complemento,
    a.bairro,
    a.cidade,
    a.uf,
    a.cep,
  ]
    .filter(Boolean)
    .join(", ");
}
