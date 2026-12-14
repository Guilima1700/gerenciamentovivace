import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { authorized } from "@/lib/access";
import {
  dateTime,
  money,
  servicePath,
  statuses,
  type ServiceData,
  type ServiceList,
} from "@/lib/service";
import { Intake } from "./intake";
import { Workflow } from "./workflow";
import { Gallery } from "./gallery";
const actions: Record<string, string> = {
  criar: "Cadastro iniciado",
  foto: "Fotografia registrada",
  receber: "Recebimento confirmado",
  avancar: "Etapa registrada",
  anotar: "Serviço realizado",
  transferir: "Transferência solicitada",
  aceitar: "Transferência recebida",
  recusar: "Transferência recusada",
  retirar: "Retirada confirmada",
  excecao: "Exceção autorizada",
  cancelar: "Cancelamento",
  bloquear: "Retenção aberta",
  liberar: "Retenção encerrada",
  contestar: "Contestação aberta",
  resolver: "Contestação resolvida",
};
export async function ServicePanel({
  params,
}: {
  params: Record<string, string>;
}) {
  const { db, permissions, profile } = await authorized(),
    oid = params.ordem || null,
    page = Math.max(1, Math.min(Number.parseInt(params.pagina) || 1, 100000));
  if (oid && !z.uuid().safeParse(oid).success) notFound();
  const { data, error } = await db.rpc("service_read", {
    oid,
    q: params.busca || "",
    situation: params.situacao || "",
    page_no: page,
    goldsmith: params.ourives === "1",
  });
  if (error) {
    if (["42501", "P0002"].includes(error.code)) notFound();
    throw new Error("Consulta de manutenção indisponível.");
  }
  function pages(total: number) {
    const link = (n: number) =>
      servicePath + "?" + new URLSearchParams({ ...params, pagina: String(n) });
    return (
      total > 25 && (
        <nav className="section-head">
          {page > 1 && <Link href={link(page - 1)}>Anterior</Link>}
          <small>
            Página {page} de {Math.ceil(total / 25)}
          </small>
          {page * 25 < total && <Link href={link(page + 1)}>Próxima</Link>}
        </nav>
      )
    );
  }
  if (oid) {
    const d = data as ServiceData,
      o = d.ordem;
    return (
      <div className="os-stack">
        <Link href={servicePath}>← Ordens de serviço</Link>
        <section className="card">
          <div className="section-head">
            <h2>OS-{o.number}</h2>
            <span className="tag">{o.status}</span>
          </div>
          <h3>{o.customer}</h3>
          <p>
            {o.phone} · {d.pecas.length} peça(s) · Previsão{" "}
            {o.due.split("-").reverse().join("/")}
          </p>
          <p>{o.requested}</p>
          {o.notes && <p>{o.notes}</p>}
          <p>
            Orçamento {money(o.estimate)} · Adiantamento {money(o.deposit)}
          </p>
          <p>
            Responsável pelo registro de custódia ·{" "}
            {d.equipe.find((x) => x.id === o.custodian)?.nome ||
              "Conta histórica"}{" "}
            ·{" "}
            {d.locais.find((x) => x.id === o.location)?.nome ||
              (o.delivered_at ? "Retirada pelo cliente" : "Local histórico")}
          </p>
          {d.bloqueios.length > 0 && (
            <p>
              Expurgo suspenso · {d.bloqueios.length} bloqueio(s) vigente(s)
            </p>
          )}
          {profile.role !== "ourives" && (
            <div className="os-tools">
              {d.recibos.map((r) => (
                <a
                  className="secondary"
                  key={r.id}
                  target="_blank"
                  rel="noreferrer"
                  href={"/api/comprovantes/" + r.id}
                >
                  PDF de {r.tipo}
                </a>
              ))}
            </div>
          )}
        </section>
        <Workflow
          data={d}
          permissions={permissions}
          actor={profile.id}
          admin={["proprietaria", "administrador"].includes(profile.role)}
        />
        <Gallery photos={d.fotos} items={d.pecas} />
        <section className="card">
          <h2>Linha do tempo</h2>
          {d.eventos.map((e) => (
            <article className="session" key={e.id}>
              <div>
                <strong>
                  {actions[e.action] || e.action} · {e.status}
                </strong>
                <p>{e.note}</p>
                <small>
                  {e.funcionario} · {e.entregou || "Recebimento"} → {e.recebeu}{" "}
                  · {e.origem || "Origem externa"} → {e.destino}
                </small>
              </div>
              <time>{dateTime(e.occurred_at)}</time>
            </article>
          ))}
          {pages(d.eventos_total)}
        </section>
      </div>
    );
  }
  const d = data as ServiceList;
  if (params.nova === "1" && permissions.includes("os.receber"))
    return (
      <div className="os-stack">
        <Link href={servicePath}>← Ordens de serviço</Link>
        <Intake locais={d.locais} />
      </div>
    );
  const inWorkshop = params.ourives === "1";
  type BenchPiece = {
    order_id: string;
    number: number;
    ordinal: number;
    description: string;
    material: string;
    status: string;
    custodian: string;
    location: string;
  };
  let workshop: { total: number; rows: BenchPiece[] } | null = null;
  if (inWorkshop) {
    const response = await db.rpc("service_goldsmith_pieces", {
      q: params.busca || "",
      situation: params.situacao || "",
      page_no: page,
    });
    if (response.error) throw new Error("Lista de peças indisponível.");
    workshop = response.data;
  }
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "America/Sao_Paulo",
  }).format(new Date());
  return (
    <div className="os-stack">
      <div className="metrics">
        {[
          ["Ordens na consulta", d.total],
          ["Em atraso", d.atrasadas],
          ["Peças com ourives", d.ourives],
          ["Fotografias ativas", d.arquivos.ativos],
        ].map(([label, value]) => (
          <div className="metric" key={label}>
            <small>{label}</small>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <section className="card">
        <div className="section-head">
          <h2>Ordens de serviço</h2>
          {permissions.includes("os.receber") && (
            <Link className="primary" href={servicePath + "?nova=1"}>
              Nova ordem
            </Link>
          )}
        </div>
        <form className="form-stack">
          <div className="os-fields">
            <label>
              Cliente, telefone ou número da ordem
              <input name="busca" defaultValue={params.busca} />
            </label>
            <label>
              Situação
              <select name="situacao" defaultValue={params.situacao || ""}>
                <option value="">Todas</option>
                {statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              name="ourives"
              value="1"
              defaultChecked={params.ourives === "1"}
            />{" "}
            Somente em posse de ourives
          </label>
          <div>
            <button className="secondary">Pesquisar ordens</button>
          </div>
        </form>
        {workshop ? (
          <>
            <h3>Peças em posse de ourives</h3>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {[
                      "Identificação",
                      "Descrição",
                      "Material",
                      "Ourives",
                      "Local",
                      "Situação",
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {workshop.rows.map((i) => (
                    <tr key={i.order_id + i.ordinal}>
                      <td>
                        <Link href={servicePath + "?ordem=" + i.order_id}>
                          OS-{i.number}-{i.ordinal}
                        </Link>
                      </td>
                      <td>{i.description}</td>
                      <td>{i.material}</td>
                      <td>{i.custodian}</td>
                      <td>{i.location}</td>
                      <td>{i.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!workshop.total && (
              <p>Nenhuma peça em posse de ourives nesta consulta.</p>
            )}
            {pages(workshop.total)}
          </>
        ) : (
          <>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {[
                      "Ordem",
                      "Cliente",
                      "Situação",
                      "Peças",
                      "Responsável",
                      "Previsão",
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.ordens.map((o) => (
                    <tr key={o.id}>
                      <td>
                        <Link
                          className="staff-link"
                          href={servicePath + "?ordem=" + o.id}
                        >
                          OS-{o.number}
                        </Link>
                      </td>
                      <td>
                        {o.customer}
                        <br />
                        <small>{o.phone}</small>
                      </td>
                      <td>{o.status}</td>
                      <td>{o.quantidade}</td>
                      <td>{o.responsavel}</td>
                      <td>
                        {o.due.split("-").reverse().join("/")}
                        {!o.completed_at &&
                          o.due < today &&
                          ![
                            "Em cadastro",
                            "Cancelada",
                            "Disponível para retirada",
                          ].includes(o.status) && <strong> · Atrasada</strong>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!d.total && <p>Nenhuma ordem encontrada.</p>}
            {pages(d.total)}
          </>
        )}
      </section>
      <section className="card">
        <h2>Armazenamento de evidências</h2>
        <p>
          {(d.arquivos.bytes / 1048576).toFixed(2)} MiB ativos, incluindo
          miniaturas · {(d.arquivos.r2 / 1048576).toFixed(2)} MiB arquivados no
          R2 · {d.arquivos.expurgados} objetos expurgados.
        </p>
      </section>
    </div>
  );
}
