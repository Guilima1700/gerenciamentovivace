"use client";
import { useState } from "react";
import { Command, Field, Choice, values } from "./command";
import type { Option } from "@/lib/service";
export function Intake({ locais }: { locais: Option[] }) {
  const [ids, setIds] = useState([0]),
    [next, setNext] = useState(1);
  return (
    <section className="card">
      <h2>Nova ordem de serviço</h2>
      <Command
        action="criar"
        label="Continuar para fotografias"
        prepare={(f) => {
          const d = values(f);
          const itens = ids.map((id) =>
            Object.fromEntries(
              ["descricao", "material", "peso", "estado", "avarias"].map(
                (k) => [k, f.get(k + "-" + id)],
              ),
            ),
          );
          for (const key in d) if (/-\d+$/.test(key)) delete d[key];
          return { d: { ...d, itens } };
        }}
      >
        <div className="os-fields">
          <Field name="cliente" label="Nome do cliente" maxLength={120} />
          <Field name="telefone" label="Telefone" type="tel" />
          <Field
            name="identificacao"
            label="Identificação para retirada"
            maxLength={80}
          />
          <Choice
            name="local"
            label="Local de recebimento"
            options={locais.filter((l) => l.tipo !== "Externo")}
          />
        </div>
        <details>
          <summary>Outra pessoa entregou as peças no balcão</summary>
          <div className="os-fields">
            <Field
              name="depositante"
              label="Nome de quem entregou as peças"
              required={false}
            />
            <Field
              name="id_depositante"
              label="Identificação de quem entregou"
              required={false}
            />
          </div>
        </details>
        <details>
          <summary>Autorizar retirada por terceiro</summary>
          <div className="os-fields">
            <Field name="terceiro" label="Nome do terceiro" required={false} />
            <Field
              name="id_terceiro"
              label="Identificação do terceiro"
              required={false}
            />
            <Field
              name="autorizacao"
              label="Referência da autorização dada pelo cliente"
              required={false}
            />
          </div>
        </details>
        <h3>Peças individualizadas · {ids.length}</h3>
        {ids.map((id, index) => (
          <fieldset key={id}>
            <legend>Peça {index + 1}</legend>
            <div className="os-fields">
              <Field name={"descricao-" + id} label="Descrição da peça" />
              <Field name={"material-" + id} label="Material" />
              <Field
                name={"peso-" + id}
                label="Peso inicial em gramas, se aplicável"
                type="number"
                required={false}
              />
              <Field name={"estado-" + id} label="Estado de conservação" />
              <Field name={"avarias-" + id} label="Arranhões e avarias" />
            </div>
            {ids.length > 1 && (
              <button
                type="button"
                className="secondary"
                onClick={() => setIds(ids.filter((x) => x !== id))}
              >
                Remover peça {index + 1}
              </button>
            )}
          </fieldset>
        ))}
        <div>
          <button
            type="button"
            className="secondary"
            disabled={ids.length >= 30}
            onClick={() => {
              setIds([...ids, next]);
              setNext(next + 1);
            }}
          >
            Adicionar outra peça
          </button>
        </div>
        <Field name="servico" label="Serviço solicitado" maxLength={1500} />
        <Field
          name="observacoes"
          label="Observações"
          required={false}
          maxLength={1500}
        />
        <div className="os-fields">
          <Field
            name="orcamento"
            label="Orçamento (R$)"
            type="number"
            defaultValue="0"
          />
          <Field
            name="sinal"
            label="Pagamento inicial (R$)"
            type="number"
            defaultValue="0"
          />
          <Field name="previsao" label="Previsão de conclusão" type="date" />
        </div>
      </Command>
    </section>
  );
}
