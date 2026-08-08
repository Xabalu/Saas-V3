/* ============================================================
   Checklist de ativação de conta — funções puras, testáveis via node
   ============================================================ */
import type { ClientAccountData } from "@/lib/db";

/** Os 8 itens que definem uma conta "rodando". Campos mapeados 1:1
 *  para campos já existentes em `ClientAccountData` (zero migração). */
export const ACTIVATION_ITEMS = [
  { key: "site", label: "Site / Landing Page publicado", field: "websiteUrl" },
  { key: "gtm", label: "GTM / GA4 configurado", field: "gtmGa4Id" },
  { key: "googleAds", label: "Conta Google Ads vinculada", field: "googleAdsId" },
  { key: "metaAds", label: "Conta de Anúncios Meta vinculada", field: "metaAdAccountId" },
  { key: "bm", label: "Gerenciador Meta (BM) vinculado", field: "metaBmId" },
  { key: "looker", label: "Looker Studio publicado", field: "lookerStudioUrl" },
  { key: "drive", label: "Pasta raiz no Drive criada", field: "driveFolderUrl" },
  { key: "pagamento", label: "Forma de pagamento registrada", field: "paymentMethod" },
] as const satisfies readonly { key: string; label: string; field: keyof ClientAccountData }[];

export interface ActivationItem {
  key: string;
  label: string;
  field: keyof ClientAccountData;
  done: boolean;
  hint: string;
}

export interface ActivationSummary {
  items: ActivationItem[];
  done: number;
  total: number;
  complete: boolean;
}

/** Deriva o progresso de ativação a partir dos campos já preenchidos. */
export function computeActivation(acc?: ClientAccountData | null): ActivationSummary {
  const items: ActivationItem[] = ACTIVATION_ITEMS.map((it) => {
    const v = acc?.[it.field];
    const done = Boolean(v && String(v).trim().length > 0);
    return { ...it, done, hint: done ? "" : `Preencha "${it.label}" na ficha técnica` };
  });
  const done = items.filter((i) => i.done).length;
  const total = items.length;
  return { items, done, total, complete: done === total };
}
