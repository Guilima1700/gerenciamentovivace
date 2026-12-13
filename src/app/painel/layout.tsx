import { authorized } from "@/lib/access";
import { roleNames } from "@/lib/catalog";
import { Navigation } from "@/components/navigation";
export default async function PanelLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { profile, permissions } = await authorized();
  return (
    <div className="workspace">
      <Navigation
        name={profile.display_name}
        role={roleNames[profile.role]}
        permissions={permissions}
      />
      <main className="content">
        {children}
        <footer className="panel-footer">
          <span>Vivace · Gestão interna</span>
          <span>CrystalCode</span>
        </footer>
      </main>
    </div>
  );
}
