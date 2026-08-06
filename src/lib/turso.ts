import { createClient, type Client as LibsqlClient } from "@libsql/client";

let cached: LibsqlClient | null = null;

/** Cria (uma única vez) o cliente Turso — chamado apenas dentro de handlers. */
export function getTurso(): LibsqlClient {
  if (cached) return cached;

  const url = process.env["TURSO_DATABASE_URL"];
  const authToken = process.env["TURSO_AUTH_TOKEN"];

  if (!url || !authToken) {
    console.warn("TURSO_DATABASE_URL ou TURSO_AUTH_TOKEN não definidos nas variáveis de ambiente. Usando cliente fallback.");
    return {
      execute: async () => ({ rows: [], columns: [], rowsAffected: 0, insertId: 0 }),
      batch: async () => [],
      close: () => {},
    } as unknown as LibsqlClient;
  }

  cached = createClient({ url, authToken });
  return cached;
}

/**
 * Proxy preguiçoso: mantém a API `turso.execute(...)` mas só instancia o
 * cliente na primeira chamada — evita que a importação do módulo derrube o
 * servidor inteiro quando as credenciais ainda não existem.
 */
export const turso = new Proxy({} as LibsqlClient, {
  get(_target, prop) {
    const client = getTurso() as unknown as Record<string | symbol, unknown>;
    const value = client[prop];
    return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(client) : value;
  },
});
