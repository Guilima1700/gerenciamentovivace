import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import bwip from "bwip-js/generic";
import { dateTime, money, servicePath, type ServiceItem } from "./service";
export type Receipt = {
  id: string;
  order_id: string;
  issued_at: string;
  kind: string;
  snapshot: {
    empresa: string;
    numero: number;
    cliente: string;
    telefone: string;
    servico: string;
    observacoes: string;
    previsao: string;
    orcamento: number;
    sinal: number;
    funcionario: string;
    pecas: ServiceItem[];
    aceite: {
      depositante?: string;
      identificacao_depositante?: string;
      dispensas?: string[];
      recebedor?: string;
      identificacao?: string;
      pago?: boolean;
      assinatura?: number[][];
      declaracao?: string;
      excecao?: string;
      autorizacao_terceiro?: string;
    };
    evidencias: { fase: string; peca: string; sha256: string }[];
  };
};
export async function makeReceipt(r: Receipt, origin: string) {
  const doc = await PDFDocument.create(),
    font = await doc.embedFont(StandardFonts.Helvetica),
    bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const s = r.snapshot;
  let page = doc.addPage([595, 842]),
    y = 790;
  function space(n: number) {
    if (y < n + 48) {
      page = doc.addPage([595, 842]);
      y = 790;
    }
  }
  function line(text: string, size = 11, heavy = false) {
    const f = heavy ? bold : font;
    let row = "";
    for (const c of String(text).normalize("NFC")) {
      let ch = c;
      try {
        f.encodeText(c);
      } catch {
        ch = "?";
      }
      if (ch === "\n" || f.widthOfTextAtSize(row + ch, size) > 490) {
        space(16);
        page.drawText(row, { x: 48, y, size, font: f });
        y -= size + 5;
        row = "";
      }
      if (ch !== "\n") row += ch;
    }
    space(16);
    page.drawText(row, { x: 48, y, size, font: f });
    y -= size + 6;
  }
  line(s.empresa, 20, true);
  line(`Ordem OS-${s.numero} · Comprovante de ${r.kind}`, 16, true);
  line("Emitido em " + dateTime(r.issued_at));
  line("Funcionário: " + s.funcionario);
  line("Cliente: " + s.cliente + " · " + s.telefone);
  line("Entregou no recebimento: " + (s.aceite.depositante || s.cliente));
  line("Serviço: " + s.servico);
  if (s.observacoes) line("Observações: " + s.observacoes);
  line(
    "Previsão: " +
      s.previsao +
      " · Orçamento: " +
      money(s.orcamento) +
      " · Adiantamento: " +
      money(s.sinal),
  );
  line("Quantidade de peças: " + s.pecas.length);
  for (const p of s.pecas) {
    space(60);
    line(`OS-${s.numero}-${p.ordinal} · ${p.description}`, 12, true);
    line(
      p.material +
        " · Peso inicial (g): " +
        (p.initial_weight ?? "não se aplica"),
    );
    line("Conservação: " + p.condition + " · Avarias: " + p.damage);
    if (p.final_condition)
      line(
        "Condição na retirada: " +
          p.final_condition +
          " · Peso final (g): " +
          (p.final_weight ?? "não informado"),
      );
  }
  for (const e of s.evidencias) {
    const item = s.pecas.find((i) => i.id === e.peca);
    line(`Foto de ${e.fase} · peça ${item?.ordinal} · SHA-256 ${e.sha256}`, 8);
  }
  const a = s.aceite;
  if (a.recebedor) {
    line("Recebedor: " + a.recebedor + " · Identificação: " + a.identificacao);
    line(a.declaracao || "");
    line("Pagamento confirmado: " + (a.pago ? "sim" : "não / não aplicável"));
    if (a.autorizacao_terceiro) line("Autorização: " + a.autorizacao_terceiro);
    if (a.excecao) line("Exceção autorizada: " + a.excecao);
    if (a.dispensas?.length)
      line(
        "Pendências dispensadas: " +
          a.dispensas
            .map((k) => {
              const i = s.pecas.find((p) => k.endsWith(p.id));
              return i ? k.split("-")[0] + " da peça " + i.ordinal : k;
            })
            .join(", "),
      );
    if (a.assinatura) {
      space(75);
      let prev: number[] | undefined;
      for (const p of a.assinatura) {
        if (prev && !p[2])
          page.drawLine({
            start: { x: 48 + prev[0] * 0.16, y: y - prev[1] * 0.16 },
            end: { x: 48 + p[0] * 0.16, y: y - p[1] * 0.16 },
            thickness: 0.9,
          });
        prev = p;
      }
      y -= 72;
    }
  }
  space(105);
  const [qr] = bwip.raw({
    bcid: "qrcode",
    text: origin + servicePath + "?ordem=" + r.order_id,
  });
  if ("pixs" in qr) {
    const scale = 74 / qr.pixx;
    qr.pixs.forEach((bit, index) => {
      if (bit)
        page.drawRectangle({
          x: 48 + (index % qr.pixx) * scale,
          y: y - (Math.floor(index / qr.pixx) + 1) * scale,
          width: scale + 0.03,
          height: scale + 0.03,
          color: rgb(0, 0, 0),
        });
    });
    y -= 82;
  }
  line("Consulta interna mediante autenticação · Recibo " + r.id, 8);
  return doc.save();
}
