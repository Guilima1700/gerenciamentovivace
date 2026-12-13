import Link from "next/link";
export default function NotFound() {
  return (
    <main className="card reserved">
      <h1>Página indisponível</h1>
      <p>Confira o endereço ou consulte as permissões da sua conta.</p>
      <Link href="/">Voltar ao painel</Link>
    </main>
  );
}
