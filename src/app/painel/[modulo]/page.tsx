import { notFound, redirect } from "next/navigation";
import { DeliveryPanel } from "@/components/delivery/panel";
import Link from "next/link";
import { ChevronRight, Layers3, ShieldCheck } from "lucide-react";
import { authorized } from "@/lib/access";
import { catalog, roleNames,canOpenModule } from "@/lib/catalog";
import { Dashboard, eventName, formatDate } from "@/components/dashboard";
import { StockPanel } from "@/components/stock-panel";
import { ServicePanel } from "@/components/service/panel";
import { CompanyForm } from "@/components/company-form";
import { ActionButton } from "@/components/forms";
import { endOthers } from "@/app/acesso/actions";

export default async function Module({
  params,
  searchParams,
}: {
  params: Promise<{ modulo: string }>;
  searchParams: Promise<Record<string,string|string[]|undefined>>;
}) {
  const { modulo } = await params;
  const item = catalog.find((i) => i[0] === modulo);
  if (!item) notFound();
  const { db, permissions, profile } = await authorized();
  const [slug, title] = item;
  if (profile.role === "motoboy" && !["entregas","seguranca"].includes(slug)) redirect("/painel/entregas");
  if (!canOpenModule(item,permissions)) notFound();
  let content: React.ReactNode;
  if (["estoque","movimentacoes","inventario"].includes(slug)) {
    const params=Object.fromEntries(Object.entries(await searchParams).filter((pair):pair is [string,string]=>typeof pair[1]==="string"));
    if(params.peca && !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(params.peca)) notFound();
    if(params.inventario && !/^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(params.inventario)) notFound();
    params.pagina=String(Math.min(1000000,Math.max(1,parseInt(params.pagina)||1)));
    content=<StockPanel section={slug} params={params}/>;
  } else if (slug === "entregas") {
    content = <DeliveryPanel params={await searchParams}/>;
  } else if (slug === "manutencoes") {
    const params=Object.fromEntries(Object.entries(await searchParams).filter((pair):pair is [string,string]=>typeof pair[1]==="string"));
    content=<ServicePanel params={params}/>;
  } else if (slug === "dashboard") {
    content = <Dashboard />;
  } else if (slug === "configuracoes") {
    const { data, error } = await db
      .from("company")
      .select("name,timezone,version")
      .single();
    if (error || !data) throw new Error("Configurações indisponíveis.");
    content = (
      <CompanyForm
        {...data}
        request={crypto.randomUUID()}
        writable={permissions.includes("empresa.editar")}
      />
    );
  } else if (slug === "funcionarios") {
    const { data, error } = await db
      .from("profiles")
      .select("id,display_name,role,active")
      .order("display_name");
    if (error) throw new Error("Equipe indisponível.");
    content = (
      <section className="card">
        <h2>Equipe da joalheria</h2>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Nome</th>
                <th>Perfil</th>
                <th>Situação</th>
              </tr>
            </thead>
            <tbody>
              {data.map((p) => (
                <tr key={p.id}>
                  <td>
                    {permissions.includes("equipe.permissoes") &&
                    !["proprietaria", "administrador"].includes(p.role) ? (
                      <Link
                        className="staff-link"
                        href={"/painel/funcionarios/" + p.id}
                      >
                        {p.display_name}
                      </Link>
                    ) : (
                      p.display_name
                    )}
                  </td>
                  <td>{roleNames[p.role]}</td>
                  <td>
                    <span className="tag">
                      {p.active ? "Ativo" : "Inativo"}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    );
  } else if (slug === "seguranca") {
    const [sessions, factor] = await Promise.all([
      db.rpc("my_sessions"),
      db.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    if (sessions.error || factor.error)
      throw new Error("Segurança indisponível.");
    content = (
      <>
        <section className="card">
          <h2>
            <ShieldCheck size={20} /> Autenticação
          </h2>
          <p>
            {factor.data.currentLevel === "aal2"
              ? "Identidade confirmada com dois fatores."
              : "Sessão autenticada com senha."}
          </p>
        </section>
        <section className="card">
          <h2>Sessões da minha conta</h2>
          {(
            sessions.data as {
              session_id: string;
              started_at: string;
              is_current: boolean;
              device: string;
            }[]
          ).map((s) => (
            <div className="session" key={s.session_id}>
              <strong>{s.is_current ? "Esta sessão" : "Outra sessão"}</strong>
              <small>Iniciada em {formatDate(s.started_at, "UTC")} UTC</small>
            </div>
          ))}
          <ActionButton action={endOthers} label="Encerrar outras sessões" />
        </section>
      </>
    );
  } else if (slug === "auditoria") {
    const { data, error } = await db
      .from("audit_events")
      .select("id,event,occurred_at,actor_id,entity")
      .order("occurred_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Auditoria indisponível.");
    content = (
      <section className="card">
        <h2>Últimos 100 eventos</h2>
        {data.length ? (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Quando (UTC)</th>
                  <th>Evento</th>
                  <th>Responsável</th>
                </tr>
              </thead>
              <tbody>
                {data.map((e) => (
                  <tr key={e.id}>
                    <td>{formatDate(e.occurred_at, "UTC")}</td>
                    <td>{eventName(e.event)}</td>
                    <td>{e.actor_id || "Provisionamento"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p>Nenhum evento registrado.</p>
        )}
      </section>
    );
  } else {
    content = (
      <section className="card reserved">
        <span className="icon-tile">
          <Layers3 />
        </span>
        <h2>Módulo previsto</h2>
        <p>
          O módulo de {title.toLowerCase()} está previsto para uma próxima
          etapa.
        </p>
        <Link href="/painel/dashboard">Voltar ao dashboard</Link>
      </section>
    );
  }
  return (
    <>
      <header className="crumb">
        Gestão interna <ChevronRight size={13} />
        <strong>{title}</strong>
      </header>
      {slug !== "dashboard" && <h1>{title}</h1>}
      {content}
    </>
  );
}
