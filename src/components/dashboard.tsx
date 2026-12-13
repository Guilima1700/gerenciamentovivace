import Link from "next/link";
import {
  ArrowUpRight,
  Clock3,
  FileClock,
  Layers3,
  LockKeyhole,
  Settings2,
  ShieldCheck,
  Users,
} from "lucide-react";
import { authorized } from "@/lib/access";
import { roleNames } from "@/lib/catalog";
export function formatDate(date: string, zone: string) {
  return new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: zone,
  }).format(new Date(date));
}
export async function Dashboard() {
  const { db, permissions, profile } = await authorized();
  const canTeam = permissions.includes("equipe.ler"),
    canAudit = permissions.includes("auditoria.ler");
  const [team, events, company] = await Promise.all([
    canTeam ? db.from("profiles").select("role,active") : null,
    canAudit
      ? db
          .from("audit_events")
          .select("event,occurred_at,id", { count: "exact" })
          .order("occurred_at", { ascending: false })
          .limit(4)
      : null,
    permissions.includes("empresa.ler")
      ? db.from("company").select("timezone,name").single()
      : null,
  ]);
  if (team?.error || events?.error || company?.error)
    throw new Error("Falha ao carregar o painel.");
  const links = [
    {
      slug: "seguranca",
      name: "Segurança da conta",
      desc: "Consulte e encerre suas sessões.",
      perm: "seguranca.ler",
      icon: ShieldCheck,
    },
    {
      slug: "funcionarios",
      name: "Funcionários",
      desc: "Consulte os perfis da equipe.",
      perm: "equipe.ler",
      icon: Users,
    },
    {
      slug: "configuracoes",
      name: "Configurações",
      desc: "Gerencie os dados da empresa.",
      perm: "empresa.ler",
      icon: Settings2,
    },
  ].filter((l) => permissions.includes(l.perm));
  return (
    <>
      <div className="overview">
        <div>
          <div className="eyebrow">
            <i /> VISÃO GERAL
          </div>
          <h1>Painel de controle</h1>
          <p>
            Bem-vindo, {profile.display_name.split(" ")[0]}. Acompanhe sua área
            de trabalho.
          </p>
        </div>
        <div className="date">
          <Clock3 size={15} />
          {new Intl.DateTimeFormat("pt-BR", {
            day: "numeric",
            month: "short",
            year: "numeric",
            timeZone: company?.data?.timezone || "America/Sao_Paulo",
          }).format(new Date())}
        </div>
      </div>
      <div className="metrics">
        <div className="metric">
          <div>
            <LockKeyhole />
            Seu perfil
          </div>
          <strong>{roleNames[profile.role]}</strong>
          <small>Conta individual</small>
        </div>
        {canTeam && (
          <Link href="/painel/funcionarios" className="metric">
            <div>
              <Users />
              Equipe ativa
            </div>
            <strong>{team?.data?.filter((p) => p.active).length}</strong>
            <small>Funcionários habilitados</small>
          </Link>
        )}
        {canAudit && (
          <Link href="/painel/auditoria" className="metric">
            <div>
              <FileClock />
              Auditoria
            </div>
            <strong>{events?.count ?? 0}</strong>
            <small>Eventos registrados</small>
          </Link>
        )}
      </div>
      <section>
        <h2>Acessos rápidos</h2>
        <div className="shortcuts">
          {links.map((l) => (
            <Link key={l.slug} href={"/painel/" + l.slug}>
              <span className="icon-tile">
                <l.icon size={20} />
              </span>
              <div>
                <strong>{l.name}</strong>
                <small>{l.desc}</small>
              </div>
              <ArrowUpRight size={16} />
            </Link>
          ))}
        </div>
      </section>
      {canAudit && (
        <section className="card">
          <div className="section-head">
            <h2>Atividade recente</h2>
            <Link href="/painel/auditoria">
              Ver auditoria <ArrowUpRight size={14} />
            </Link>
          </div>
          {events?.data?.length ? (
            events.data.map((e) => (
              <div className="list-row" key={e.id}>
                <Layers3 size={16} />
                <strong>{eventName(e.event)}</strong>
                <small>
                  {formatDate(
                    e.occurred_at,
                    company?.data?.timezone || "America/Sao_Paulo",
                  )}
                </small>
              </div>
            ))
          ) : (
            <p className="muted">As alterações auditadas aparecerão aqui.</p>
          )}
        </section>
      )}
    </>
  );
}
export function eventName(event: string) {
  return (
    (
      {
        "empresa.atualizada": "Configurações da empresa atualizadas",
        "perfil.criado": "Perfil individual criado",
        "perfil.atualizado": "Perfil individual atualizado",
        "permissao.alterada": "Permissão individual alterada",
      } as Record<string, string>
    )[event] || event
  );
}
