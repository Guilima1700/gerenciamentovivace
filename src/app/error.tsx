"use client";
export default function ErrorPage({
  reset,
}: {
  error: Error;
  reset: () => void;
}) {
  return (
    <section className="card" role="alert">
      <h2>Não foi possível carregar a operação</h2>
      <p>
        Consulte o histórico para confirmar se o pedido foi registrado antes de
        enviá-lo novamente.
      </p>
      <button type="button" onClick={reset}>
        Recarregar a tela
      </button>
    </section>
  );
}
