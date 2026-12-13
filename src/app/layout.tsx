import type { Metadata } from "next";
import "./globals.css";
import { RegisterWorker } from "@/components/register-worker";
export const metadata: Metadata = {
  title: "Vivace · Gestão interna",
  description:
    "Portal interno da Vivace Joalheria, produzido pela CrystalCode.",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        {children}
        <RegisterWorker />
      </body>
    </html>
  );
}
