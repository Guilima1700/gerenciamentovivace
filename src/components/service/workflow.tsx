"use client";
import { useState } from "react";
import { Command, Field, Choice } from "./command";
import { Capture } from "./capture";
import { Checkout } from "./checkout";
import type { ServiceData } from "@/lib/service";
export function Workflow({
  data,
  permissions,
  actor,
  admin,
}: {
  data: ServiceData;
  permissions: string[];
  actor: string;
  admin: boolean;
}) {
  const o = data.ordem,
    can = (s: string) => permissions.includes("os." + s),
    mine = o.custodian === actor,
    free = mine && !o.transfer_to;
  const ready =
    !!o.received_at &&
    !o.delivered_at &&
    ["Disponível para retirada", "Cancelada"].includes(o.status);
  const working =
    !!o.received_at &&
    !data.conclusao &&
    !["Em contestação", "Cancelada", "Entregue"].includes(o.status);
  const [transfer, setTransfer] = useState("atual");
  const target = transfer === "atual" ? o.status : transfer;
  return (
    <>
      {free &&
        ((o.status === "Em cadastro" && can("receber")) ||
          (o.received_at &&
            !o.delivered_at &&
            [
              "Retornou à joalheria",
              "Conferência de qualidade",
              "Disponível para retirada",
              "Cancelada",
            ].includes(o.status) &&
            can("retirar"))) && (
          <Capture
            key={o.version}
            order={o}
            items={data.pecas}
            phase={o.status === "Em cadastro" ? "recebimento" : "devolucao"}
          />
        )}
      {free && o.status === "Em cadastro" && can("receber") && (
        <section className="card">
          <h2>Confirmar o recebimento</h2>
          <Command
            action="receber"
            order={o}
            label="Confirmar recebimento e emitir comprovante"
            prepare={(f) => ({ d: { confirmado: f.has("confirmado") } })}
          >
            <label>
              <input name="confirmado" type="checkbox" required /> Conferi as
              peças, as condições de entrada e a localização física.
            </label>
          </Command>
        </section>
      )}
      {o.transfer_to && (
        <section className="card">
          <h2>Transferência aguardando aceite</h2>
          <p>
            {data.equipe.find((s) => s.id === o.transfer_to)?.nome} ·{" "}
            {data.locais.find((l) => l.id === o.transfer_location)?.nome}
          </p>
          {actor === o.transfer_to && can("executar") && (
            <Command
              action="aceitar"
              order={o}
              label="Confirmar que recebi as peças"
            />
          )}
          {(mine || actor === o.transfer_to) && can("executar") && (
            <details>
              <summary>Recusar ou cancelar transferência</summary>
              <Command action="recusar" order={o} label="Registrar recusa">
                <Field name="nota" label="Motivo" />
              </Command>
            </details>
          )}
        </section>
      )}
      {free && working && can("executar") && (
        <section className="card">
          <h2>Execução da manutenção</h2>
          {data.transicoes.length > 0 && (
            <Command action="avancar" order={o} label="Registrar etapa">
              <Choice
                name="situacao"
                label="Próxima situação"
                options={data.transicoes.map((s) => ({ id: s, nome: s }))}
              />
              {o.status === "Aguardando orçamento" && (
                <Field
                  name="orcamento"
                  label="Valor do orçamento (R$)"
                  type="number"
                  defaultValue={o.estimate}
                />
              )}
              <Field
                name="nota"
                label={
                  o.status === "Aguardando aprovação"
                    ? "Referência do aceite do orçamento pelo cliente"
                    : "Resultado da etapa"
                }
                maxLength={1500}
              />
            </Command>
          )}
          <details>
            <summary>Registrar serviço realizado</summary>
            <Command
              action="anotar"
              order={o}
              label="Adicionar à linha do tempo"
            >
              <Field name="nota" label="Serviço realizado" maxLength={1500} />
            </Command>
          </details>
          <details>
            <summary>Transferir responsabilidade</summary>
            <Command
              action="transferir"
              order={o}
              label="Solicitar aceite do destinatário"
            >
              <label>
                Finalidade
                <select
                  value={transfer}
                  onChange={(e) => setTransfer(e.target.value)}
                >
                  <option value="atual">
                    Transferência interna na mesma etapa
                  </option>
                  {o.status === "Orçamento aprovado" && (
                    <option>Enviada ao ourives</option>
                  )}
                  {o.status === "Em manutenção" && (
                    <option>Retornou à joalheria</option>
                  )}
                </select>
              </label>
              <input type="hidden" name="situacao" value={target} />
              <Choice
                name="responsavel"
                label="Destinatário da transferência"
                options={data.equipe.filter(
                  (p) =>
                    p.id !== actor &&
                    (transfer === "Enviada ao ourives"
                      ? p.perfil === "ourives"
                      : transfer === "Retornou à joalheria"
                        ? p.perfil !== "ourives"
                        : true),
                )}
              />
              <Choice
                name="local"
                label="Local de destino"
                options={data.locais.filter(
                  (l) =>
                    transfer === "Enviada ao ourives" || l.tipo !== "Externo",
                )}
              />
              <Field
                name="nota"
                label={
                  o.status === "Em manutenção"
                    ? "Serviços executados e motivo do retorno"
                    : "Motivo da transferência"
                }
              />
            </Command>
          </details>
        </section>
      )}
      {free && ready && can("retirar") && (
        <Checkout order={o} items={data.pecas} />
      )}
      {ready && admin && !mine && can("excecao") && (
        <details className="card">
          <summary>Autorizar retirada excepcional</summary>
          <p>
            A autorização permite dispensar foto final, peso ou confirmação
            financeira. A identificação e o aceite do recebedor continuam
            obrigatórios.
          </p>
          <Command
            action="excecao"
            order={o}
            label="Autorizar exceção"
            prepare={(f) => ({
              d: { nota: f.get("nota"), dispensas: f.getAll("dispensa") },
            })}
          >
            {data.pecas.map((i) => (
              <fieldset key={i.id}>
                <legend>
                  Peça {i.ordinal} · {i.description}
                </legend>
                <label>
                  <input
                    type="checkbox"
                    name="dispensa"
                    value={"foto-" + i.id}
                  />{" "}
                  Dispensar foto final
                </label>
                {i.initial_weight !== null && (
                  <label>
                    <input
                      type="checkbox"
                      name="dispensa"
                      value={"peso-" + i.id}
                    />{" "}
                    Dispensar peso final
                  </label>
                )}
              </fieldset>
            ))}
            {o.estimate > o.deposit && (
              <label>
                <input type="checkbox" name="dispensa" value="pagamento" />{" "}
                Dispensar confirmação financeira
              </label>
            )}
            <Field name="nota" label="Pendências autorizadas e justificativa" />
          </Command>
        </details>
      )}
      {o.exception_note && (
        <p className="card">Exceção autorizada · {o.exception_note}</p>
      )}
      {can("reter") && (
        <details className="card">
          <summary>Reclamações, retenção e cancelamento</summary>
          {o.status !== "Em contestação" ? (
            <Command action="contestar" order={o} label="Abrir contestação">
              <Field name="nota" label="Motivo da contestação" />
            </Command>
          ) : (
            <Command action="resolver" order={o} label="Resolver contestação">
              <Field name="nota" label="Decisão e fundamento" />
            </Command>
          )}
          <Command action="bloquear" order={o} label="Suspender expurgo">
            <Choice
              name="tipo"
              label="Natureza do bloqueio"
              options={[
                { id: "reclamacao", nome: "Reclamação" },
                { id: "investigacao", nome: "Investigação" },
                { id: "excepcional", nome: "Retenção excepcional" },
              ]}
            />
            <Field name="nota" label="Justificativa da retenção" />
          </Command>
          {data.bloqueios
            .filter((h) => h.reason !== "contestacao")
            .map((h) => (
              <Command
                key={h.id}
                action="liberar"
                order={o}
                label="Encerrar bloqueio"
              >
                <p>
                  {h.reason} · {h.justification}
                </p>
                <input type="hidden" name="bloqueio" value={h.id} />
                <Field name="nota" label="Fundamento da liberação" />
              </Command>
            ))}
          {!data.conclusao &&
            !["Em contestação", "Cancelada", "Entregue"].includes(o.status) && (
              <Command action="cancelar" order={o} label="Cancelar serviço">
                <Field name="nota" label="Justificativa do cancelamento" />
              </Command>
            )}
        </details>
      )}
    </>
  );
}
