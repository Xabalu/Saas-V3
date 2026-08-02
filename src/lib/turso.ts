import { createClient } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";

function loadEnvFallback() {
  if (process.env.TURSO_DATABASE_URL && process.env.TURSO_AUTH_TOKEN) {
    return;
  }
  try {
    const envPath = path.join(process.cwd(), ".env");
    if (fs.existsSync(envPath)) {
      const content = fs.readFileSync(envPath, "utf-8");
      for (const line of content.split("\n")) {
        const trimmed = line.trim();
        if (trimmed && !trimmed.startsWith("#") && trimmed.includes("=")) {
          const [k, ...v] = trimmed.split("=");
          const key = k.trim();
          const val = v.join("=").trim().replace(/^["']|["']$/g, "");
          if (!process.env[key]) {
            process.env[key] = val;
          }
        }
      }
    }
  } catch (err) {
    console.warn("Erro ao ler fallback do .env em turso.ts:", err);
  }
}

function getTursoClient() {
  loadEnvFallback();
  const url = process.env.TURSO_DATABASE_URL;
  const authToken = process.env.TURSO_AUTH_TOKEN;

  if (!url || !authToken) {
    throw new Error(
      "TURSO_DATABASE_URL e TURSO_AUTH_TOKEN precisam estar definidos no .env ou no ambiente do servidor."
    );
  }

  return createClient({ url, authToken });
}

/** Instância singleton do cliente Turso — usar apenas no servidor. */
export const turso = getTursoClient();
