import { Field } from "@/components/service/command";
export function AddressFields({
  address = {},
}: {
  address?: Record<string, string>;
}) {
  const fields = {
    logradouro: "Rua ou avenida",
    numero: "Número",
    complemento: "Complemento",
    bairro: "Bairro",
    cidade: "Cidade",
    uf: "UF",
    cep: "CEP",
  };
  return (
    <div className="os-fields">
      {Object.entries(fields).map(([key, label]) => (
        <Field
          key={key}
          name={key}
          label={label}
          defaultValue={address[key]}
          required={key !== "complemento"}
          maxLength={key === "uf" ? 2 : 140}
        />
      ))}
    </div>
  );
}
