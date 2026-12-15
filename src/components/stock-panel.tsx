import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import bwipjs from "bwip-js/generic";
import { authorized } from "@/lib/access";
import {
  fields,
  movements,
  states,
  type Base,
  type StockData,
  type Piece,
  type EventRow,
  type Moves,
  type Counts,
} from "@/lib/stock";
import { Command, Print, Scan } from "./stock-controls";
type Params = Record<string, string>;
function Field({
  name,
  label,
  type = "text",
  required = false,
}: {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        required={required}
        min={type === "number" ? 0 : undefined}
        step="any"
      />
    </label>
  );
}
function Hidden({ name, value }: { name: string; value: string | number }) {
  return <input type="hidden" name={name} value={value} />;
}
function Select({
  name,
  label,
  options,
  optional = false,
  value,
}: {
  name: string;
  label: string;
  options: string[][];
  optional?: boolean;
  value?: string;
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value || ""} required={!optional}>
        <option value="">{optional ? "Todos" : "Selecione"}</option>
        {options.map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}
function Box({
  title,
  children,
  open,
}: {
  title: string;
  children: React.ReactNode;
  open?: boolean;
}) {
  return (
    <details className="card" open={open}>
      <summary>{title}</summary>
      {children}
    </details>
  );
}
export async function StockPanel({
  section,
  params,
}: {
  section: string;
  params: Params;
}) {
  const { db, permissions, profile } = await authorized();
  const can = (p: string) => permissions.includes(p);
  async function read<T>(part: string) {
    const { data, error } = await db.rpc("stock_read", {
      section: part,
      filters: {
        ...params,
        paginacao_v2: true,
        incluir_modelos:
          section === "estoque" && !params.peca && can("estoque.cadastrar"),
      },
    });
    if (error) throw new Error("Consulta patrimonial indisponível.");
    return data as T;
  }
  const base = await read<Base>("base");
  const loc = base.locations.map((l) => [l.id, l.label + " · " + l.kind]),
    staff = base.staff.map((s) => [s.id, s.name]);
  const place = (id: string | null) =>
      base.locations.find((l) => l.id === id)?.label || "—",
    person = (id: string) =>
      base.staff.find((s) => s.id === id)?.name || id || "—";
  function pages(total: number, field = "pagina") {
    const n = Number(params[field]) || 1;
    const link = (p: number) =>
      "?" + new URLSearchParams({ ...params, [field]: String(p) });
    return (
      <nav className="section-head">
        {n > 1 && <Link href={link(n - 1)}>Anterior</Link>}
        <small>
          Página {n} de {Math.max(1, Math.ceil(total / 25))} · {total} registros
        </small>
        {25 * n < total && <Link href={link(n + 1)}>Próxima</Link>}
      </nav>
    );
  }
  function history(events: EventRow[]) {
    return events.map((e) => (
      <article className="session" key={e.id}>
        <div>
          <strong>
            {e.movement} · {e.state}
          </strong>
          <p>
            {e.origin ? place(e.origin) : "Entrada externa"} →{" "}
            {place(e.location_id)} · {e.reason}
          </p>
          <small>
            Autor {e.actor_id ? person(e.actor_id) : "Destinatário"} · Responsável {e.custodian_id ? person(e.custodian_id) : e.recipient}
            {e.delivery_id && can("entrega.ler") && <> · <Link href={"/painel/entregas?id="+e.delivery_id}>Consultar entrega</Link></>}
            {e.approved_by && " · Aprovação " + person(e.approved_by)}{" "}
              {e.order_ref || (e.movement==="Venda" ? "Venda "+e.id : "")}
          </small>
        </div>
        <time>
          {new Date(e.occurred_at).toLocaleString("pt-BR", {
            timeZone: "America/Sao_Paulo",
          })}
        </time>
      </article>
    ));
  }
  if (params.peca && section === "estoque") {
    const { piece, events, photos, total } = await read<{
      total: number;
      piece: Piece;
      events: EventRow[];
      photos: string[];
    }>("historico");
    if (!piece) notFound();
    const svg = (bcid: string) =>
      "data:image/svg+xml;base64," +
      Buffer.from(
        bwipjs.toSVG({
          bcid,
          text: piece.reference,
          scale: 2,
          ...(bcid === "code128" ? { height: 10 } : {}),
          padding: 8,
          backgroundcolor: "FFFFFF",
        }),
      ).toString("base64");
    return (
      <>
        <Link href="/painel/estoque">← Estoque</Link>
        <section className="card">
          <div className="print-label">
            <strong>{piece.name}</strong>
            <p>
              {piece.reference} · SKU {piece.sku}
            </p>
            {["code128", "qrcode"].map((k) => (
              <Image
                unoptimized
                width={180}
                height={58}
                key={k}
                src={svg(k)}
                alt={k}
                style={{
                  height: 68,
                  width: "auto",
                  maxWidth: "100%",
                  objectFit: "contain",
                }}
              />
            ))}
          </div>
          <Print />
          <p>
            {piece.state} · {place(piece.location_id)} ·{" "}
            {piece.owner_name || "Joalheria"} · Entrada {piece.entered} · Origem{" "}
            {piece.details?.origem}
          </p>
          <dl>
            {Object.entries(fields).map(
              ([k, v]) =>
                piece.details?.[k] && (
                  <div key={k}>
                    <dt>{v}</dt>
                    <dd>{piece.details[k]}</dd>
                  </div>
                ),
            )}
          </dl>
          {photos.map((p, i) => (
            <Image
              unoptimized
              height={160}
              key={i}
              alt={"Fotografia " + (i + 1)}
              width="160"
              src={
                p.startsWith("r2:")
                  ? `/fotos/${piece.id}/${p.slice(3)}`
                  : "data:image/jpeg;base64," + p
              }
            />
          ))}
        </section>
        {piece.service_order && can("os.ler") && <Link className="staff-link" href={"/painel/manutencoes?ordem="+piece.service_order}>Consultar ordem de serviço</Link>}
        {!piece.service_order && can("estoque.mover") && (
          <Box title="Registrar movimentação">
            <Command op="mover" label="Registrar ou solicitar autorização">
              <Hidden name="peca" value={piece.id} />
              <Hidden name="versao" value={piece.sequence_no} />
              <Select
                name="tipo"
                label="Movimentação"
                options={movements.map((x) => [x, x])}
              />
              <Select name="destino" label="Destino físico" options={loc} />
              <Select
                name="responsavel"
                label="Responsável pela custódia"
                options={staff}
              />
              <Field
                name="substituta"
                label="Código da peça substituta (troca)"
              />
              <Field
                name="destinatario"
                label="Destinatário (saídas externas)"
              />
              <Field
                name="ordem"
                label="Ordem e destinatário (obrigatórios nas saídas controladas)"
              />
              <Field name="motivo" label="Motivo" required />
            </Command>
          </Box>
        )}
        <section className="card">
          <h2>Histórico individual</h2>
          {history(events)}
          {total > 25 && pages(total)}
        </section>
      </>
    );
  }
  if (section === "estoque") {
    const data = await read<StockData>(section);
    return (
      <>
        <div className="metrics">
          {[
            ["Unidades", data.total],
            ["Disponíveis da loja", data.available],
            ["De clientes", data.clients],
          ].map(([k, n]) => (
            <div className="metric" key={k}>
              <small>{k}</small>
              <strong>{n}</strong>
            </div>
          ))}
        </div>
        {can("estoque.cadastrar") && (
          <>
            <Box title="Cadastrar localização">
              <Command op="local" label="Cadastrar local">
                <Field name="nome" label="Nome ou endereço" required />
                <Select
                  name="tipo"
                  label="Tipo"
                  options={[
                    "Vitrine",
                    "Gaveta",
                    "Cofre",
                    "Setor",
                    "Externo",
                    "Outra",
                  ].map((x) => [x, x])}
                />
              </Command>
            </Box>
            <Box title="Cadastrar produto de catálogo">
              <Command op="produto" label="Cadastrar produto">
                <Field name="nome" label="Nome" required />
                <Field name="sku" label="SKU" required />
                {Object.entries(fields).map(([k, v]) => (
                  <Field
                    key={k}
                    name={k}
                    label={v}
                    type={
                      ["peso", "custo", "preco"].includes(k) ? "number" : "text"
                    }
                  />
                ))}
                <label>
                  Fotografias JPEG (até três, 250 KB cada)
                  <input
                    type="file"
                    name="fotos"
                    accept="image/jpeg"
                    multiple
                  />
                </label>
              </Command>
            </Box>
            <Box
              title="Entrada de unidade física"
              open={
                params.modelo !== undefined ||
                params.lista !== undefined ||
                undefined
              }
            >
              <form className="form-stack">
                <label>
                  Filtrar modelos por SKU ou nome
                  <input name="modelo" defaultValue={params.modelo} />
                </label>
                <button className="secondary">Buscar modelo</button>
              </form>
              {base.modelsTotal > 25 && pages(base.modelsTotal, "lista")}
              <Command op="entrada" label="Registrar entrada">
                <Select
                  name="produto"
                  label="Produto de catálogo"
                  options={base.products.map((g) => [
                    g.id,
                    g.sku + " · " + g.name,
                  ])}
                />
                <Field
                  name="codigo"
                  label="Código individual da peça (barras e QR)"
                  required
                />
                <Field
                  name="cliente"
                  label="Proprietário cliente (em branco para peça da joalheria)"
                />
                <Field name="origem" label="Origem da peça" required />
                <details>
                  <summary>Características individuais e fotografias</summary>
                  {[
                    "peso",
                    "tamanho",
                    "pedras",
                    "quilates",
                    "material",
                    "certificado",
                    "garantia",
                    "custo",
                    "preco",
                  ].map((k) => (
                    <Field
                      key={k}
                      name={k}
                      label={fields[k]}
                      type={
                        ["peso", "preco", "custo"].includes(k)
                          ? "number"
                          : "text"
                      }
                    />
                  ))}
                  <label>
                    Fotografias da peça (JPEG)
                    <input
                      type="file"
                      name="fotos"
                      multiple
                      accept="image/jpeg"
                    />
                  </label>
                </details>
                <Field
                  name="data"
                  label="Data de entrada"
                  type="date"
                  required
                />
                <Select name="destino" label="Localização" options={loc} />
                <Field
                  name="motivo"
                  label="Origem e motivo da entrada"
                  required
                />
              </Command>
            </Box>
          </>
        )}
        <section className="card">
          <form className="form-stack">
            <label>
              Pesquisar peça, SKU ou característica
              <input name="busca" defaultValue={params.busca} />
            </label>
            <Select
              optional
              name="local"
              label="Localização"
              options={loc}
              value={params.local}
            />
            <label>
              Categoria
              <input name="categoria" defaultValue={params.categoria} />
            </label>
            <Select
              optional
              name="situacao"
              label="Situação"
              options={states.map((x) => [x, x])}
              value={params.situacao}
            />
            <Select
              optional
              name="posse"
              label="Propriedade"
              options={[
                ["Loja", "Joalheria"],
                ["Cliente", "Cliente"],
              ]}
              value={params.posse}
            />
            <button className="secondary">Filtrar</button>
          </form>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  {["Peça", "Produto", "Propriedade", "Local", "Situação"].map(
                    (x) => (
                      <th key={x}>{x}</th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {data.rows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link className="staff-link" href={"?peca=" + p.id}>
                        {p.reference}
                      </Link>
                    </td>
                    <td>{p.name}</td>
                    <td>{p.owner_name || "Joalheria"}</td>
                    <td>{place(p.location_id)}</td>
                    <td>{p.state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages(data.total)}
        </section>
      </>
    );
  }
  if (section === "movimentacoes") {
    const data = await read<Moves>(section);
    return (
      <>
        <Link className="secondary" href="/painel/estoque">
          Selecionar peça para movimentar
        </Link>
        <section className="card">
          <h2>Aguardando autorização</h2>
          {!data.pending.length && <p>Nenhum pedido pendente nesta página.</p>}
          {data.pendingTotal > 25 && pages(data.pendingTotal, "lista")}
          {data.pending.map((r) => (
            <article className="card" key={r.id}>
              <Link
                className="staff-link"
                href={"/painel/estoque?peca=" + r.payload.peca}
              >
                {r.payload.tipo} · Ver peça
              </Link>
              <p>
                Destino {place(r.payload.destino)} · Ordem e destinatário{" "}
                {r.payload.ordem} {r.payload.destinatario} · {r.payload.motivo}{" "}
                {r.payload.substituta &&
                  " · Substituta " + r.payload.substituta}
              </p>
              <p>
                Solicitante {person(r.author)} · Responsável{" "}
                {person(r.payload.responsavel)}
              </p>
              {can("estoque.aprovar") &&
                profile.id !== r.author &&
                ["aprovar", "recusar"].map((op) => (
                  <Command
                    key={op}
                    op={op}
                    label={
                      op === "aprovar"
                        ? "Autorizar e movimentar"
                        : "Recusar pedido"
                    }
                  >
                    <Hidden name="pedido" value={r.id} />
                  </Command>
                ))}
            </article>
          ))}
        </section>
        <section className="card">
          <h2>Movimentações registradas</h2>
          {data.rows.map((e) => (
            <div key={e.id}>
              <Link href={"/painel/estoque?peca=" + e.piece_id}>
                {e.reference}
              </Link>
              {history([e])}
            </div>
          ))}
          {pages(data.total)}
        </section>
      </>
    );
  }
  const data = await read<Counts>("inventario"),
    inv = data.selected?.id ? data.selected : null;
  return (
    <>
      {can("inventario.contar") && (
        <Box title="Abrir inventário">
          <Command op="abrir" label="Iniciar conferência">
            <Field name="nome" label="Identificação do inventário" required />
            <Select
              optional
              name="local"
              label="Escopo por localização"
              options={loc}
            />
            <Field name="categoria" label="Categoria (em branco para todas)" />
            <label>
              <input type="checkbox" name="cego" value="true" /> Conferência
              cega
            </label>
          </Command>
        </Box>
      )}
      <section className="card">
        <h2>Inventários</h2>
        {data.countTotal > 25 && pages(data.countTotal, "lista")}
        {data.counts.map((c) => (
          <p key={c.id}>
            <Link className="staff-link" href={"?inventario=" + c.id}>
              {c.label} · {c.status}
              {c.blind ? " · Cego" : ""}
            </Link>
          </p>
        ))}
      </section>
      {inv && (
        <section className="card">
          <h2>{inv.label}</h2>
          {data.total > 25 && pages(data.total)}
          {inv.status === "Aberto" && can("inventario.contar") && (
            <>
              <Command op="ler" label="Conferir peça">
                <Hidden name="inventario" value={inv.id} />
                <Select name="local" label="Local observado" options={loc} />
                <Scan />
              </Command>
              <Command op="encerrar" label="Encerrar contagem">
                <Hidden name="inventario" value={inv.id} />
              </Command>
            </>
          )}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Peça</th>
                  <th>Local observado</th>
                  <th>Conferência</th>
                  <th>Ajuste</th>
                </tr>
              </thead>
              <tbody>
                {data.lines.map((l) => (
                  <tr key={l.piece}>
                    <td>{l.reference}</td>
                    <td>{place(l.observed)}</td>
                    <td>
                      {inv.blind && inv.status === "Aberto"
                        ? "Lida"
                        : !l.observed
                          ? inv.status === "Aberto"
                            ? "A conferir"
                            : "Ausente"
                          : !l.expected
                            ? "Fora do escopo"
                            : l.expected !== l.observed
                              ? "Local incorreto · esperado " +
                                place(l.expected)
                              : "Conforme"}
                    </td>
                    <td>
                      {l.adjusted ? (
                        "Aprovado"
                      ) : inv.status === "Encerrado" &&
                        l.expected !== l.observed &&
                        can("estoque.aprovar") &&
                        profile.id !== inv.author &&
                        profile.id !== inv.closed_by &&
                        profile.id !== l.counter ? (
                        <Command op="ajustar" label="Aprovar ajuste">
                          <Hidden name="inventario" value={inv.id} />
                          <Hidden name="peca" value={l.piece} />
                        </Command>
                      ) : (
                        "—"
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
