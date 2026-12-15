"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  ArrowLeftRight,
  BarChart3,
  Bell,
  Boxes,
  BriefcaseBusiness,
  ChevronDown,
  ClipboardList,
  FileCheck,
  FileClock,
  Gem,
  HandCoins,
  Handshake,
  LayoutDashboard,
  LogOut,
  Menu,
  Package,
  Receipt,
  Settings2,
  ShieldCheck,
  Store,
  Truck,
  Users,
  Wallet,
  Wrench,
  X,
} from "lucide-react";
import { Brand } from "./brand";
import { groups, canOpenModule } from "@/lib/catalog";
import { logout } from "@/app/acesso/actions";
const icons: Record<string, typeof Gem> = {
  dashboard: LayoutDashboard,
  estoque: Package,
  movimentacoes: ArrowLeftRight,
  inventario: ClipboardList,
  manutencoes: Wrench,
  entregas: Truck,
  ourives: Gem,
  clientes: Users,
  vendas: Receipt,
  financeiro: Wallet,
  fornecedores: Store,
  consignacoes: Handshake,
  garantias: FileCheck,
  comissoes: HandCoins,
  relatorios: BarChart3,
  seguranca: ShieldCheck,
  auditoria: FileClock,
  funcionarios: BriefcaseBusiness,
  notificacoes: Bell,
  configuracoes: Settings2,
};
export function Navigation({
  permissions,
  name,
  role,
}: {
  permissions: string[];
  name: string;
  role: string;
}) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  return (
    <>
      <div className="mobilebar">
        <Brand />
        <button aria-label="Abrir navegação" onClick={() => setOpen(true)}>
          <Menu />
        </button>
      </div>
      {open && (
        <button
          aria-label="Fechar navegação"
          className="scrim"
          onClick={() => setOpen(false)}
        />
      )}
      <aside className={"sidebar " + (open ? "visible" : "")}>
        <div className="side-brand">
          <Brand />
          <button
            className="mobile-close"
            onClick={() => setOpen(false)}
            aria-label="Fechar"
          >
            <X size={20} />
          </button>
        </div>
        <nav aria-label="Módulos">
          {groups.map((group) => {
            const items = group.items.filter((i) =>
              canOpenModule(i, permissions) && (role !== "Motoboy" || ["entregas","seguranca"].includes(i[0])),
            );
            if (!items.length) return null;
            return (
              <details
                key={group.title}
                open={
                  ["Visão geral", "Administração"].includes(group.title) ||
                  items.some((i) => path === "/painel/" + i[0])
                }
              >
                <summary>
                  {group.title}
                  <ChevronDown size={13} />
                </summary>
                {items.map(([slug, label]) => {
                  const Icon = icons[slug] || Boxes;
                  const active = path === "/painel/" + slug;
                  return (
                    <Link
                      onClick={() => setOpen(false)}
                      key={slug}
                      href={"/painel/" + slug}
                      aria-current={active ? "page" : undefined}
                      className={active ? "selected" : ""}
                    >
                      <Icon size={17} />
                      {label}
                    </Link>
                  );
                })}
              </details>
            );
          })}
        </nav>
        <div className="side-user">
          <span className="avatar">
            {name
              .split(" ")
              .map((s) => s[0])
              .slice(0, 2)
              .join("")}
          </span>
          <div>
            <strong>{name}</strong>
            <small>{role}</small>
          </div>
          <form action={logout}>
            <button aria-label="Sair da conta" title="Sair da conta">
              <LogOut size={16} />
            </button>
          </form>
        </div>
      </aside>
    </>
  );
}
