"use client";
import { useEffect, useRef, useState } from "react";
import { customerReceipt } from "./actions";
export default function CustomerConfirmation() {
  const secret = useRef(""),
    [receipt, setReceipt] =
      useState<Awaited<ReturnType<typeof customerReceipt>>>(null),
    [message, setMessage] = useState(
      "Abra o link pessoal recebido por e-mail para consultar as peças.",
    ),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const token = location.hash.slice(1);
    if (!token) return;
    secret.current = token;
    history.replaceState(null, "", location.pathname);
    customerReceipt(token, null)
      .then((r) => {
        setReceipt(r);
        setMessage(r ? "" : "Link inválido, expirado ou já utilizado.");
      })
      .catch(() => setMessage("Falha de conexão. Reabra o link recebido."));
  }, []);
  return (
    <main className="customer-delivery">
      <section className="card">
        <h1>Confirmação de entrega</h1>
        {receipt && <h2>Entrega {receipt.numero}</h2>}
        {receipt?.pecas && (
          <form
            className="form-stack"
            onSubmit={async (e) => {
              e.preventDefault();
              if (busy) return;
              setBusy(true);
              const f = new FormData(e.currentTarget);
              try {
                const r = await customerReceipt(
                  secret.current,
                  String(f.get("nome")),
                );
                setReceipt(r);
                setMessage(
                  r?.confirmada
                    ? "Recebimento confirmado."
                    : "Link inválido, expirado ou já utilizado.",
                );
              } catch {
                setMessage(
                  "Sem confirmação do servidor. Consulte o link antes de repetir.",
                );
              } finally {
                setBusy(false);
              }
            }}
          >
            <p>Confira os códigos das peças que recebeu antes de confirmar.</p>
            <ul>
              {receipt.pecas.map((p) => (
                <li key={p}>{p}</li>
              ))}
            </ul>
            <label>
              Nome de quem recebeu
              <input name="nome" minLength={2} maxLength={120} required />
            </label>
            <label>
              <input type="checkbox" required /> Recebi todas as peças listadas
              acima.
            </label>
            <button className="primary" disabled={busy}>
              Confirmar recebimento
            </button>
          </form>
        )}
        {message && <p role="status">{message}</p>}
      </section>
    </main>
  );
}
