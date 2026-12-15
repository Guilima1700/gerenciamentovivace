import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { authorized } from "@/lib/access";
import { dateTime, money } from "@/lib/service";
import {
  deliveryPath as path,
  type Courier,
  type Delivery,
  type DeliveryList,
  type Person,
} from "@/lib/delivery";
import { Choice, Field } from "@/components/service/command";
import { DeliveryForm } from "./form";
import { AddressFields } from "./address";
import { DeliveryDetail, DeliveryReceipt } from "./detail";

function NewDelivery({ drivers }: { drivers: Person[] }) {
  return (
    <section className="card">
      <h2>Solicitar entrega</h2>
      <DeliveryForm action="solicitar" label="Registrar solicitação">
        <div className="os-fields">
          <Field
            name="venda"
            label="Referência da venda no histórico patrimonial"
          />
          <Field name="cliente" label="Nome do destinatário" />
          <Field name="telefone" label="Telefone do destinatário" type="tel" />
          <Choice
            name="motoboy"
            label="Motoboy autorizado"
            options={drivers.filter((d) => d.liberado)}
          />
          <Choice
            name="pagamento"
            label="Situação do pagamento"
            options={["Pago", "Parcial", "Pendente"].map((s) => ({
              id: s,
              nome: s,
            }))}
          />
          <Field
            name="previsao"
            label="Previsão de entrega"
            type="datetime-local"
          />
        </div>
        <AddressFields />
        <label>
          Códigos individuais das peças vendidas
          <textarea
            name="codigos"
            required
            placeholder="Um código por linha"
            rows={3}
          />
        </label>
        <Field name="lacre" label="Identificação do lacre" required={false} />
        <Field
          name="observacoes"
          label="Observações internas"
          required={false}
        />
      </DeliveryForm>
    </section>
  );
}
function CourierForm({ p, c }: { p: Person; c?: Courier }) {
  return (
    <details>
      <summary>
        {p.nome} ·{" "}
        {c
          ? c.active && c.authorized
            ? "Autorizado"
            : "Bloqueado"
          : "Sem cadastro"}
      </summary>
      <DeliveryForm
        action="entregador"
        label="Salvar cadastro"
        version={c?.version ?? 0}
      >
        <input type="hidden" name="motoboy" value={p.id} />
        <div className="os-fields">
          <Field
            name="telefone"
            label="Telefone do entregador"
            defaultValue={c?.phone}
            type="tel"
          />
          <Field
            name="documento"
            label="Identificação do entregador"
            defaultValue={c?.document}
          />
          <Field
            name="empresa"
            label="Transportadora ou autônomo"
            defaultValue={c?.company}
          />
        </div>
        <label>
          Situação do cadastro
          <select name="ativo" defaultValue={String(c?.active ?? true)}>
            <option value="true">Ativo</option>
            <option value="false">Inativo</option>
          </select>
        </label>
        <label>
          Autorização de transporte
          <select
            name="autorizado"
            defaultValue={String(c?.authorized ?? false)}
          >
            <option value="false">Bloqueado</option>
            <option value="true">Autorizado</option>
          </select>
        </label>
      </DeliveryForm>
      <Link href={path + "?motoboy=" + p.id}>
        Histórico e ocorrências deste entregador
      </Link>
    </details>
  );
}
type Params = Record<string, string | string[] | undefined>;
export async function DeliveryPanel({ params }: { params: Params }) {
  const { db, profile, permissions } = await authorized(),
    mobile = profile.role === "motoboy";
  const query = (k: string) =>
    typeof params[k] === "string" ? (params[k] as string) : "";
  const id = query("id"),
    seller = query("vendedor"),
    driver = query("motoboy"),
    tab = query("fila") || "todas",
    page = Math.min(100000, Math.max(1, parseInt(query("pagina")) || 1));
  if ([id, seller, driver].some((v) => v && !z.uuid().safeParse(v).success))
    notFound();
  if (
    !["todas", "pendentes", "andamento", "concluidas", "atrasadas"].includes(
      tab,
    )
  )
    notFound();
  const { data, error } = await db.rpc("delivery_read", {
    oid: id || null,
    seller: seller || null,
    driver: driver || null,
    page_no: page,
  });
  if (error?.code === "42501") notFound();
  if (error || !data)
    throw new Error("Não foi possível consultar as entregas.");
  const pages = (total: number) => {
    const link = (n: number) =>
      path +
      "?" +
      new URLSearchParams({
        ...(id ? { id } : {}),
        ...(seller ? { vendedor: seller } : {}),
        ...(driver ? { motoboy: driver } : {}),
        ...(tab !== "todas" ? { fila: tab } : {}),
        ...(query("transito") === "1" ? { transito: "1" } : {}),
        pagina: String(n),
      });
    return (
      total > 25 && (
        <nav className="os-tools">
          {page > 1 && <Link href={link(page - 1)}>Anterior</Link>}
          <span>
            Página {page} de {Math.ceil(total / 25)}
          </span>
          {page * 25 < total && <Link href={link(page + 1)}>Próxima</Link>}
        </nav>
      )
    );
  };
  if (id) {
    const order = data as Delivery;
    order.eventPage = page;
    if (query("recibo")) {
      if (!/^[1-9]\d{0,17}$/.test(query("recibo"))) notFound();
      const receipt = await db.rpc("delivery_receipt", {
        oid: id,
        rid: query("recibo"),
      });
      if (receipt.error || !receipt.data) notFound();
      return <DeliveryReceipt o={order} e={receipt.data} />;
    }
    return (
      <>
        <DeliveryDetail
          o={order}
          mobile={mobile}
          user={profile.id}
          permissions={permissions}
        />
        {pages(order.eventos_total)}
      </>
    );
  }
  const d = data as DeliveryList;
  const transitQuery = new URLSearchParams({
    transito: "1",
    ...(seller ? { vendedor: seller } : {}),
    ...(driver ? { motoboy: driver } : {}),
  });
  if (!mobile && query("transito") === "1") {
    const transit = await db.rpc("delivery_transit", {
      seller: seller || null,
      driver: driver || null,
      page_no: page,
    });
    if (transit.error || !transit.data)
      throw new Error("Não foi possível consultar as peças em transporte.");
    const rows = transit.data.lista as {
      delivery: string;
      number: number;
      reference: string;
      description: string;
      courier: string;
      customer: string;
      due: string;
      price: number;
      status: string;
    }[];
    return (
      <div className="os-stack">
        <Link href={path}>Voltar para entregas</Link>
        <section className="card">
          <h2>Mercadorias em transporte</h2>
          {rows.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    {[
                      "Peça",
                      "Entrega",
                      "Motoboy",
                      "Destinatário",
                      "Previsão",
                      "Valor",
                      "Situação",
                    ].map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((p) => (
                    <tr key={p.reference}>
                      <td>
                        {p.reference} · {p.description}
                      </td>
                      <td>
                        <Link href={path + "?id=" + p.delivery}>
                          {p.number}
                        </Link>
                      </td>
                      <td>{p.courier}</td>
                      <td>{p.customer}</td>
                      <td>{dateTime(p.due)}</td>
                      <td>{money(p.price)}</td>
                      <td>{p.status}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p>Nenhuma peça em transporte nesta consulta.</p>
          )}
          {pages(transit.data.total)}
        </section>
      </div>
    );
  }
  if (
    query("nova") === "1" &&
    !mobile &&
    permissions.includes("entrega.solicitar")
  )
    return (
      <div className="os-stack">
        <Link href={path}>Voltar para entregas</Link>
        <NewDelivery drivers={d.motoboys || []} />
      </div>
    );
  const queue = await db.rpc("delivery_queue", {
    tab,
    seller: seller || null,
    driver: driver || null,
    page_no: page,
  });
  if (queue.error || !queue.data)
    throw new Error("Não foi possível consultar a fila de entregas.");
  const filtered = queue.data as Pick<
    DeliveryList,
    "concluidas" | "total" | "lista"
  >;
  return (
    <div className="os-stack">
      {!mobile && (
        <div className="metrics">
          {[
            ["Aguardando autorização", d.pendentes],
            ["Em andamento", d.andamento],
            ["Concluídas", filtered.concluidas],
            ["Atrasadas", d.atrasadas],
            ["Peças em transporte", d.transporte?.quantidade],
            ["Valor em transporte", money(d.transporte?.valor ?? 0)],
          ].map(([k, v]) => (
            <div key={k} className="metric">
              <span>{k}</span>
              <strong>{v}</strong>
            </div>
          ))}
        </div>
      )}
      <section className="card">
        <div className="section-head">
          <h2>{mobile ? "Minhas entregas" : "Expedição e entregas"}</h2>
          {!mobile && (
            <Link href={path + "?" + transitQuery.toString()}>
              Mercadorias em transporte
            </Link>
          )}
          {!mobile && permissions.includes("entrega.solicitar") && (
            <Link className="primary" href={path + "?nova=1"}>
              Solicitar entrega
            </Link>
          )}
        </div>
        {!mobile && (
          <form className="os-fields">
            <label>
              Fila de entregas
              <select name="fila" defaultValue={tab}>
                <option value="todas">Todas</option>
                <option value="pendentes">Aguardando autorização</option>
                <option value="andamento">Em andamento</option>
                <option value="concluidas">Concluídas</option>
                <option value="atrasadas">Atrasadas</option>
              </select>
            </label>
            {["vendedor", "motoboy"].map((name, i) => {
              const people = i ? d.motoboys : d.equipe;
              return (
                <label key={name}>
                  {i ? "Motoboy" : "Vendedor"}
                  <select name={name} defaultValue={i ? driver : seller}>
                    <option value="">Todos</option>
                    {people?.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.nome}
                      </option>
                    ))}
                  </select>
                </label>
              );
            })}
            <button className="secondary">Filtrar histórico</button>
          </form>
        )}
        {filtered.lista.length ? (
          filtered.lista.map((o) => (
            <article key={o.id} className="session">
              <Link className="staff-link" href={path + "?id=" + o.id}>
                Entrega {o.number} · {o.customer}
              </Link>
              <p>
                {o.status} · {dateTime(o.due)}{" "}
                {o.late && <strong>· Atrasada</strong>}
              </p>
            </article>
          ))
        ) : (
          <p>Nenhuma entrega nesta consulta.</p>
        )}
        {pages(filtered.total)}
      </section>
      {!mobile && (
        <section className="card">
          <h2>Ocorrências recentes</h2>
          {d.ocorrencias?.length ? (
            d.ocorrencias.map((e) => (
              <p key={e.id}>
                <Link href={path + "?id=" + e.delivery}>
                  Entrega {e.number}
                </Link>{" "}
                · {dateTime(e.at)} · {e.tipo} · {e.nota}
              </p>
            ))
          ) : (
            <p>Nenhuma ocorrência nesta consulta.</p>
          )}
        </section>
      )}
      {d.politica && (
        <section className="card">
          <h2>Entregadores e autorizações</h2>
          {d.motoboys?.map((p) => (
            <CourierForm
              key={p.id}
              p={p}
              c={d.cadastros?.find((c) => c.id === p.id)}
            />
          ))}
          <hr />
          <DeliveryForm
            action="limite"
            label="Atualizar limite"
            version={d.politica.version}
          >
            <Field
              name="limite"
              type="number"
              label="Valor de alto risco a partir de (R$)"
              defaultValue={d.politica.threshold}
            />
          </DeliveryForm>
          <p>
            Canal de confirmação independente{" "}
            {d.politica.email_enabled ? "habilitado" : "desabilitado"}.
          </p>
        </section>
      )}
    </div>
  );
}
