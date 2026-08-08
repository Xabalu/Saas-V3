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
} from "@/lib/server-db";
import type {
  Client,
  Niche,
  Template,
  Slide,
  PipelineColumn,
  PlanoComercial,
  HistoryEntry,
} from "@/lib/db";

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
    onSuccess: (_, variables) => {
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
