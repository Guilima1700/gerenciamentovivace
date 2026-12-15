import Link from "next/link";
import {
  addressText,
  deliveryEvents,
  deliveryPath as path,
  type Delivery,
  type DeliveryEvent,
} from "@/lib/delivery";
import { dateTime, money } from "@/lib/service";
import { Field, Choice } from "@/components/service/command";
import { AddressFields } from "./address";
import { DeliveryForm, PrintReceipt } from "./form";
export function EventDetails({ e, o }: { e: DeliveryEvent; o: Delivery }) {
  const labels: Record<string, string> = {
    anterior: "Endereço anterior",
    novo: "Novo endereço",
    destino: "Endereço autorizado",
    nota: "Registro",
    situacao: "Situação",
    anterior_situacao: "Situação anterior",
    recebedor: "Recebedor",
    metodo: "Confirmação",
    comprovacao: "Comprovação",
    contato_verificado: "Contato conferido",
    pecas: "Peças",
    ocorrencia: "Ocorrência",
    latitude: "Latitude",
    longitude: "Longitude",
    lacre: "Lacre",
    quantidade: "Quantidade",
    venda: "Venda",
    telefone: "Telefone",
    limite: "Limite aplicado",
    fase: "Etapa",
    local: "Local conferido",
  };
  return (
    <dl>
      {Object.entries(e.dados)
        .filter(([k, v]) => labels[k] && v !== "" && v != null)
        .map(([k, v]) => {
          const value = Array.isArray(v)
            ? v
                .map((id) => o.pecas.find((p) => p.id === id)?.codigo ?? id)
                .join(", ")
            : typeof v === "object"
              ? addressText(v as Record<string, string>)
              : k === "local"
                ? (o.locais?.find((l) => l.id === v)?.nome ?? String(v))
                : String(v);
          return (
            <div key={k}>
              <dt>{labels[k]}</dt>
              <dd>{value}</dd>
            </div>
          );
        })}
    </dl>
  );
}
export function DeliveryDetail({
  o,
  mobile,
  user,
  permissions,
}: {
  o: Delivery;
  mobile: boolean;
  user: string;
  permissions: string[];
}) {
  const status = o.status,
    can = (s: string) => permissions.includes("entrega." + s);
  const note = (text = "Justificativa") => (
    <Field name="nota" label={text} maxLength={1000} />
  );
  const form = (
    action: string,
    label: string,
    children?: React.ReactNode,
    position = false,
  ) => (
    <section className="card" key={action}>
      <h2>{label}</h2>
      <DeliveryForm
        action={action}
        label={label}
        id={o.id}
        version={o.version}
        position={position}
      >
        {children}
      </DeliveryForm>
    </section>
  );
  const moving = ["Em transporte", "A confirmar", "Entrega parcial"].includes(
    status,
  );
  return (
    <div className="os-stack">
      <Link href={path}>Voltar para entregas</Link>
      <section className="card">
        <div className="section-head">
          <h2>Entrega {o.number}</h2>
          <strong className="tag">{status}</strong>
        </div>
        <h3>{o.customer}</h3>
        <p>{addressText(o.address)}</p>
        <p>
          {o.phone} · Previsão {dateTime(o.due)}
        </p>
        <p>
          Motoboy · {o.motoboy}
          {o.seal && " · Lacre " + o.seal}
        </p>
        {!mobile && (
          <p>
            Venda {o.venda} · {o.vendedor} · {money(o.total ?? 0)} ·{" "}
            {o.pagamento}
            {o.risco && " · Alto risco"}
          </p>
        )}
        {o.observacoes && <p>{o.observacoes}</p>}
        <h3>Peças · {o.pecas.length}</h3>
        <ul>
          {o.pecas.map((i) => (
            <li key={i.id}>
              {i.codigo} · {i.situacao}
            </li>
          ))}
        </ul>
      </section>
      {((mobile && (moving || status === "Retorno solicitado")) ||
        (!mobile &&
          (can("expedir") || user === o.solicitante) &&
          [
            "Aguardando autorização",
            "Em transporte",
            "Retorno solicitado",
            "Entrega parcial",
          ].includes(status))) &&
        form(
          "foto",
          "Registrar fotografia",
          <label>
            {status === "Aguardando autorização"
              ? "Fotografia da embalagem"
              : "Evidência da entrega"}
            <input type="file" name="foto" accept="image/*" required />
          </label>,
          mobile,
        )}
      {o.fotos.length > 0 && (
        <section className="card">
          <h2>Fotografias</h2>
          {o.fotos.map((f) => (
            <p key={f.id}>
              {f.expurgo ? (
                "Expurgada em " + dateTime(f.expurgo)
              ) : (
                <a
                  className="staff-link"
                  href={"/api/evidencias/" + f.id}
                  target="_blank"
                  rel="noreferrer"
                >
                  Visualizar fotografia · {dateTime(f.instante)}
                </a>
              )}
            </p>
          ))}
        </section>
      )}
      {user === o.solicitante &&
        can("solicitar") &&
        ["Aguardando autorização", "Autorizada"].includes(status) && (
          <details className="card">
            <summary>Revisar endereço e solicitar nova autorização</summary>
            <DeliveryForm
              action="endereco"
              label="Enviar destino para aprovação"
              id={o.id}
              version={o.version}
            >
              <AddressFields address={o.address} />
              {note("Motivo da alteração do endereço")}
            </DeliveryForm>
          </details>
        )}
      {!mobile &&
        can("aprovar") &&
        user !== o.solicitante &&
        status === "Aguardando autorização" &&
        form(
          "aprovar",
          "Autorizar destino e expedição",
          <>
            {note(
              "Referência independente usada para conferir venda, endereço e contato",
            )}
            <Field
              name="email"
              type="email"
              label="E-mail do cliente conferido na venda"
              required={o.canal}
            />
          </>,
        )}
      {mobile &&
        status === "Autorizada" &&
        form(
          "aceitar",
          "Confirmar recebimento das peças",
          <p>Confira peças, embalagem e lacre antes de assumir a custódia.</p>,
          true,
        )}
      {!mobile &&
        can("expedir") &&
        status === "Recebida pelo motoboy" &&
        (!o.risco || user !== o.solicitante) &&
        form("saida", "Confirmar saída física")}
      {mobile &&
        moving &&
        form(
          "tentativa",
          "Solicitar confirmação do cliente",
          <fieldset>
            <legend>Peças apresentadas ao destinatário</legend>
            {o.pecas
              .filter((p) =>
                ["Em transporte", "A confirmar"].includes(p.situacao),
              )
              .map((p) => (
                <label key={p.id}>
                  <input type="checkbox" name="pecas" value={p.id} />
                  {p.codigo}
                </label>
              ))}
          </fieldset>,
          true,
        )}
      {!mobile &&
        can("administrar") &&
        !o.canal &&
        status === "A confirmar" &&
        user !== o.solicitante &&
        form(
          "alternativa",
          "Registrar confirmação administrativa",
          <>
            <p>
              Menor nível de segurança. Confira diretamente com o destinatário
              pelo telefone verificado na autorização.
            </p>
            <Field name="recebedor" label="Nome de quem recebeu" />
            {note("Como o recebimento foi confirmado")}
          </>,
        )}
      {mobile &&
        (moving || status === "Retorno solicitado") &&
        form(
          "ocorrencia",
          "Registrar ocorrência",
          <>
            <Choice
              name="tipo"
              label="Tipo de ocorrência"
              options={[
                "Destinatário ausente",
                "Endereço incorreto",
                "Recusa",
                "Atraso",
                "Retorno",
                "Extravio",
              ].map((s) => ({ id: s, nome: s }))}
            />
            {note("Relato do entregador")}
          </>,
          true,
        )}
      {!mobile &&
        (user === o.solicitante || can("aprovar")) &&
        [
          "Aguardando autorização",
          "Autorizada",
          "Recebida pelo motoboy",
          "Em transporte",
          "Entrega parcial",
          "A confirmar",
        ].includes(status) &&
        form("cancelar", "Cancelar e solicitar conferência", note())}
      {!mobile &&
        can("expedir") &&
        ["Retorno solicitado", "Extravio em investigação"].includes(status) &&
        form(
          "conferir",
          "Conferir peças fisicamente devolvidas",
          <>
            <Choice
              name="local"
              label="Local da conferência"
              options={o.locais || []}
            />
            <Field name="codigos" label="Códigos lidos nas peças devolvidas" />
            {note("Condição das peças e do lacre")}
          </>,
        )}
      {status !== "Em contestação" &&
        form("contestar", "Abrir contestação", note("Motivo da contestação"))}
      {!mobile &&
        can("aprovar") &&
        (status === "Em contestação" ||
          status === "Extravio em investigação" ||
          o.investigacao) &&
        form(
          "resolver",
          status === "Extravio em investigação"
            ? "Concluir investigação e registrar perda das peças pendentes"
            : "Encerrar apuração",
          note("Conclusão da investigação"),
        )}
      <section className="card">
        <h2>Cadeia de custódia e comprovantes</h2>
        {o.eventos.map((e) => (
          <article key={e.id} className="session">
            <h3>{deliveryEvents[e.kind] ?? e.kind}</h3>
            <p>
              {dateTime(e.at)} · {e.nome}
            </p>
            <EventDetails e={e} o={o} />
            {["aceitar", "recebimento_cliente"].includes(e.kind) && (
              <Link
                href={
                  path +
                  "?id=" +
                  o.id +
                  "&recibo=" +
                  e.id +
                  "&pagina=" +
                  (o.eventPage ?? 1)
                }
              >
                Abrir comprovante para impressão
              </Link>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
export function DeliveryReceipt({ o, e }: { o: Delivery; e: DeliveryEvent }) {
  return (
    <section className="card delivery-receipt">
      <h2>{deliveryEvents[e.kind]}</h2>
      <p>
        Entrega {o.number} · Registro {e.id}
      </p>
      <p>
        {dateTime(e.at)} · {e.nome}
      </p>
      <p>Destinatário · {o.customer}</p>
      <EventDetails e={e} o={o} />
      <div className="os-tools">
        <PrintReceipt />
        <Link href={path + "?id=" + o.id}>Voltar à entrega</Link>
      </div>
    </section>
  );
}
