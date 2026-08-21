import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  getClients,
  getClient,
  createClient as createClientFn,
  updateClient as updateClientFn,
  deleteClient as deleteClientFn,
  getNiches,
  createNiche as createNicheFn,
  updateNiche as updateNicheFn,
  deleteNiche as deleteNicheFn,
  getPipelineColumns,
  upsertPipelineColumns as upsertPipelineColumnsFn,
  getTemplates,
  getTemplate,
  createTemplate as createTemplateFn,
  updateTemplate as updateTemplateFn,
  deleteTemplate as deleteTemplateFn,
  saveTemplateSlidesChunk as saveTemplateSlidesChunkFn,
  getPlanosComerciais,
  createPlanoComercial as createPlanoComercialFn,
  updatePlanoComercial as updatePlanoComercialFn,
  deletePlanoComercial as deletePlanoComercialFn,
  clearAndSeedPlanosComerciais as clearAndSeedPlanosComercialsFn,
  ensureMonthlySnapshot as ensureMonthlySnapshotFn,
  getMonthlySnapshots as getMonthlySnapshotsFn,
  getAiSettings as getAiSettingsFn,
  saveAiSettings as saveAiSettingsFn,
  getClassificationsByClient as getClassificationsByClientFn,
  saveClassificationSnapshot as saveClassificationSnapshotFn,
  runClassificationAi as runClassificationAiFn,
  runClassificationAudit as runClassificationAuditFn,
  fetchWebEvidence as fetchWebEvidenceFn,
} from "@/lib/server-db";
import type {
  Client,
  Niche,
  Template,
  Slide,
  PipelineColumn,
  PlanoComercial,
  HistoryEntry,
  ClassificationData,
  ClassificationSnapshot,
  AiSettingsView,
} from "@/lib/db";
import type { WebEvidenceResult } from "@/lib/server-db";
import {
  DEFAULT_NVIDIA_MODEL,
  type RunClassificationAiInput,
  type RunClassificationAuditInput,
  type RawAiResult,
} from "@/lib/classification";

// ---------------------------------------------------------------------------
// Query Keys
// ---------------------------------------------------------------------------
export const queryKeys = {
  clients: ["clients"] as const,
  monthlySnapshots: ["monthlySnapshots"] as const,
  client: (id: string) => ["clients", id] as const,
  niches: ["niches"] as const,
  pipelineColumns: ["pipelineColumns"] as const,
  templates: ["templates"] as const,
  template: (id: string) => ["templates", id] as const,
  planosComerciais: ["planosComerciais"] as const,
  classifications: (clientId: string) => ["classifications", clientId] as const,
  aiSettings: ["aiSettings"] as const,
};

// ---------------------------------------------------------------------------
// CLIENTS
// ---------------------------------------------------------------------------
export function useClients() {
  return useQuery({
    queryKey: queryKeys.clients,
    queryFn: () => getClients(),
    initialData: [],
    // Sem isto o React Query considera o array vazio como dado "fresco"
    // durante o staleTime e nunca busca os planos reais no banco.
    initialDataUpdatedAt: 0,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}


export function useClient(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.client(id ?? ""),
    queryFn: () => (id ? getClient({ data: id }) : null),
    enabled: !!id,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useCreateClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<Client, "id">) => createClientFn({ data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.clients }),
  });
}

export function useUpdateClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; patch: Partial<Client>; newHistory?: HistoryEntry[] }) =>
      updateClientFn({ data: args }),
    onMutate: async (variables) => {
      // Cancela refetches pendentes para não sobrescrever o rollback otimista
      await qc.cancelQueries({ queryKey: queryKeys.clients });
      if (variables.id) {
        await qc.cancelQueries({ queryKey: queryKeys.client(variables.id) });
      }

      const previousClients = qc.getQueryData<Client[]>(queryKeys.clients);
      const previousClient = variables.id
        ? qc.getQueryData<Client | null>(queryKeys.client(variables.id))
        : null;

      // Aplicação otimista na lista de clientes
      if (previousClients) {
        qc.setQueryData<Client[]>(queryKeys.clients, (old = []) =>
          old.map((c) => (c.id === variables.id ? { ...c, ...variables.patch } : c)),
        );
      }

      // Aplicação otimista no detalhe do cliente
      if (variables.id && previousClient) {
        qc.setQueryData<Client | null>(queryKeys.client(variables.id), {
          ...previousClient,
          ...variables.patch,
        });
      }

      return { previousClients, previousClient };
    },
    onError: (_err, variables, context) => {
      // Rollback determinístico
      if (context?.previousClients) {
        qc.setQueryData(queryKeys.clients, context.previousClients);
      }
      if (variables.id && context?.previousClient) {
        qc.setQueryData(queryKeys.client(variables.id), context.previousClient);
      }
    },
    onSettled: (_, __, variables) => {
      qc.invalidateQueries({ queryKey: queryKeys.clients });
      if (variables.id) {
        qc.invalidateQueries({ queryKey: queryKeys.client(variables.id) });
      }
    },
  });
}

export function useDeleteClient() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteClientFn({ data: id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.clients }),
  });
}

// ---------------------------------------------------------------------------
// NICHES
// ---------------------------------------------------------------------------
export function useNiches() {
  return useQuery({
    queryKey: queryKeys.niches,
    queryFn: () => getNiches(),
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useCreateNiche() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<Niche, "id">) => createNicheFn({ data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.niches }),
  });
}

export function useUpdateNiche() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; patch: Partial<Niche> }) => updateNicheFn({ data: args }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.niches }),
  });
}

export function useDeleteNiche() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteNicheFn({ data: id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.niches }),
  });
}

// ---------------------------------------------------------------------------
// PIPELINE COLUMNS
// ---------------------------------------------------------------------------
export function usePipelineColumns() {
  return useQuery({
    queryKey: queryKeys.pipelineColumns,
    queryFn: () => getPipelineColumns(),
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useUpsertPipelineColumns() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (cols: PipelineColumn[]) => upsertPipelineColumnsFn({ data: cols }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.pipelineColumns }),
  });
}

// ---------------------------------------------------------------------------
// TEMPLATES
// ---------------------------------------------------------------------------
export function useTemplates() {
  return useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => getTemplates(),
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useTemplate(id: string | undefined) {
  return useQuery({
    queryKey: queryKeys.template(id ?? ""),
    queryFn: () => (id ? getTemplate({ data: id }) : null),
    enabled: !!id,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useCreateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<Template, "id">) => createTemplateFn({ data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.templates }),
  });
}

export function useUpdateTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; patch: Partial<Template> }) => updateTemplateFn({ data: args }),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: queryKeys.templates });
      if (variables.id) {
        qc.invalidateQueries({ queryKey: queryKeys.template(variables.id) });
      }
    },
  });
}

export function useDeleteTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteTemplateFn({ data: id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.templates }),
  });
}

export function useSaveTemplateSlidesChunk() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { templateId: string; slides: Slide[]; isFirstChunk: boolean }) =>
      saveTemplateSlidesChunkFn({ data: args }),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({ queryKey: queryKeys.templates });
      qc.invalidateQueries({ queryKey: queryKeys.template(variables.templateId) });
    },
  });
}

// ---------------------------------------------------------------------------
// PLANOS COMERCIAIS
// ---------------------------------------------------------------------------
export function usePlanosComerciais() {
  return useQuery({
    queryKey: queryKeys.planosComerciais,
    queryFn: () => getPlanosComerciais(),
    initialData: [],
    // Sem isto o React Query considera o array vazio como dado "fresco"
    // durante o staleTime e nunca busca os planos reais no banco.
    initialDataUpdatedAt: 0,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}


export function useCreatePlanoComercial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: Omit<PlanoComercial, "id">) => createPlanoComercialFn({ data }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.planosComerciais }),
  });
}

export function useUpdatePlanoComercial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { id: string; patch: Partial<PlanoComercial> }) => updatePlanoComercialFn({ data: args }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.planosComerciais }),
  });
}

export function useDeletePlanoComercial() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deletePlanoComercialFn({ data: id }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.planosComerciais }),
  });
}

export function useClearAndSeedPlanosComerciais() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (planos: Omit<PlanoComercial, "id">[]) => clearAndSeedPlanosComercialsFn({ data: planos }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.planosComerciais }),
  });
}

// ---------------------------------------------------------------------------
// SNAPSHOTS MENSAIS
// ---------------------------------------------------------------------------
export function useMonthlySnapshots() {
  return useQuery({
    queryKey: queryKeys.monthlySnapshots,
    queryFn: () => getMonthlySnapshotsFn(),
    initialData: [],
    initialDataUpdatedAt: 0,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

/** Garante (idempotente) o snapshot do mês e invalida a lista de snapshots. */
export function useEnsureMonthlySnapshot() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (monthKey: string) => ensureMonthlySnapshotFn({ data: monthKey }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.monthlySnapshots }),
  });
}

// ---------------------------------------------------------------------------
// CLASSIFICAÇÕES DE CLIENTE (Análise e Classificação)
// ---------------------------------------------------------------------------
export function useClassificationByClient(clientId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.classifications(clientId ?? ""),
    queryFn: () => (clientId ? getClassificationsByClientFn({ data: clientId }) : []),
    enabled: !!clientId,
    initialData: [] as ClassificationSnapshot[],
    initialDataUpdatedAt: 0,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useSaveClassification() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (args: { clientId: string; data: ClassificationData }) =>
      saveClassificationSnapshotFn({ data: args }),
    onSuccess: (_, variables) => {
      qc.invalidateQueries({
        queryKey: queryKeys.classifications(variables.clientId),
      });
    },
  });
}

// ---------------------------------------------------------------------------
// IA (NVIDIA NIM) — chave lida no servidor, cliente vê só { hasKey, model }
// ---------------------------------------------------------------------------
export function useAiSettings() {
  return useQuery({
    queryKey: queryKeys.aiSettings,
    queryFn: () => getAiSettingsFn(),
    initialData: {
      hasKey: false,
      model: DEFAULT_NVIDIA_MODEL,
      hasSearchKey: false,
      webSearchEnabled: false,
    } satisfies AiSettingsView,
    initialDataUpdatedAt: 0,
    staleTime: 30_000,
    gcTime: 300_000,
  });
}

export function useSaveAiSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      apiKey: string;
      model: string;
      searchKey?: string;
      webSearchEnabled?: boolean;
    }) => saveAiSettingsFn({ data: input }),
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.aiSettings }),
  });
}

export function useRunClassificationAi() {
  return useMutation({
    mutationFn: (input: RunClassificationAiInput) => runClassificationAiFn({ data: input }),
  });
}

/** ETAPA 2 — gera só o markdown da auditoria (chamada separada da etapa 1). */
export function useRunClassificationAudit() {
  return useMutation({
    mutationFn: (input: RunClassificationAuditInput) => runClassificationAuditFn({ data: input }),
  });
}

/** PASSO 0 — coleta evidência real do cliente na web (Tavily) antes da IA.
 *  Retorna { evidence, queriesRun, searchFailed }. */
export function useFetchWebEvidence() {
  return useMutation({
    mutationFn: (input: RunClassificationAiInput) => fetchWebEvidenceFn({ data: input }),
  });
}

export type { RawAiResult, WebEvidenceResult };
