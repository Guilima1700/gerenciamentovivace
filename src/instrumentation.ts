import type { Instrumentation } from "next";
// Os caminhos de recuperação, parâmetros, cabeçalhos e mensagens podem conter dados pessoais.
export const onRequestError: Instrumentation.onRequestError = (
  error,
  _request,
  context,
) => {
  const digest =
    error && typeof error === "object" && "digest" in error
      ? error.digest
      : undefined;
  console.error(
    JSON.stringify({
      event: "request_failed",
      at: new Date().toISOString(),
      routeType: context.routeType,
      digest:
        typeof digest === "string" && /^\d{1,32}$/.test(digest)
          ? digest
          : undefined,
    }),
  );
};
