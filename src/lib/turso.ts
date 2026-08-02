import { createClient } from "@libsql/client";

function getTursoClient() {
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new Error(
      "TURSO_DATABASE_URL e TURSO_AUTH_TOKEN precisam estar definidos nas variáveis de ambiente."
    );
  }

  return createClient({ url, authToken });
}

/** Instância singleton do cliente Turso — usar apenas no servidor. */
export const turso = getTursoClient();
