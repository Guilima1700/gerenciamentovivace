import { Brand } from "./brand";
import { Specimen } from "./specimen";
import { Gem, ShieldCheck } from "lucide-react";
export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="entry">
      <section className="entry-main">
        <header>
          <Brand />
        </header>
        <div className="entry-body">{children}</div>
        <footer>
          <ShieldCheck size={15} /> Acesso interno <span>CrystalCode</span>
        </footer>
      </section>
      <aside className="plate" aria-label="Política de retenção de fotografias operacionais">
        <div className="plate-head">
          <span>
            <Gem size={16} /> CONTROLE PATRIMONIAL
          </span>
        </div>
        <Specimen />
        <div className="plate-caption">
          <span>RETENÇÃO DE FOTOGRAFIAS</span>
          <h2>Cinco meses</h2>
          <p>
            O prazo começa na conclusão da operação. Reclamações e investigações abertas suspendem a exclusão.
          </p>
        </div>
      </aside>
    </main>
  );
}
