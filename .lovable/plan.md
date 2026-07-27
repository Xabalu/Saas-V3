# Plano: SaaS Método V3 — Sistema Comercial PAI

## Escopo real
CRM comercial local-first com pipeline Kanban de 8 estágios, apresentador de slides fullscreen (RN1/RN2 com injeção de perguntas por nicho), gerador de propostas A4 imprimíveis, dashboard de KPIs e base de clientes com trilha de auditoria. Dual-theme (dark padrão + light) sem FOUC, com persistência em `localStorage`.

## Decisões de especialista (lacunas preenchidas)
- **Stack**: TanStack Start (o projeto já é TanStack Router, não Next.js — vou adaptar mantendo toda a arquitetura de rotas, componentes e design system idênticos ao pedido). Isso é obrigatório na plataforma; nada de valor se perde.
- **Persistência**: Dexie.js (IndexedDB) local-first como especificado. **Sem** sync com Turso nesta primeira entrega (exigiria backend/secrets e foge do escopo de UI local-first). Deixo a camada de repositório isolada para plugar sync depois.
- **Estado global**: Zustand (leve, sem boilerplate) para `useOperatorStore`, `useThemeStore`, `usePipelineStore`.
- **Drag & drop Kanban**: `@dnd-kit/core` + `@dnd-kit/sortable` (padrão de mercado, acessível).
- **PDF/Impressão**: `@media print` CSS puro + `window.print()` — evita dependência pesada; força fundo branco/texto escuro no print.
- **Roteamento**: rotas separadas (`/`, `/progresso`, `/templates`, `/escopos`, `/clientes`, `/dashboard`, `/templates/$id/apresentar`) — cada uma com `head()` próprio.
- **Sem FOUC**: injeto script inline no `__root` que lê `localStorage.theme` antes do primeiro paint e aplica classe `light-theme` no `<html>`.
- **Tipografia**: Inter (body) + Sora (display, dourada) via `<link>` no root head.
- **Ícones**: lucide-react (já disponível).
- **Seeds**: nichos exemplo (Odontologia, Estética, Direito) e 1 template RN1 + 1 RN2 com slides institucionais placeholder — para a app abrir usável.

## Arquitetura de arquivos
```text
src/
  styles.css                       # tokens dark/light, print styles, scrollbar hide
  routes/
    __root.tsx                     # shell + header + theme toggle + nav + no-FOUC script
    index.tsx                      # landing → redirect /progresso
    progresso.tsx                  # Kanban
    templates.tsx                  # Gestor de nichos + templates
    templates.$id.apresentar.tsx   # Apresentador fullscreen
    escopos.tsx                    # Gerador A4
    clientes.tsx                   # Base + ficha modal
    dashboard.tsx                  # KPIs + gráficos
  lib/
    db.ts                          # Dexie schema + seeds
    stores/
      theme-store.ts
      operator-store.ts
    utils/
      currency.ts                  # BRL format
      cpf-cnpj.ts                  # mask + validate
  components/
    app-shell/{Header,ThemeToggle,OperatorSelect,NavMenu}.tsx
    kanban/{KanbanBoard,KanbanColumn,SortableClientCard,KanbanNavArrow,StageDeltaModal,NewLeadModal,NewClientModal,ManageColumnsModal}.tsx
    templates/{NicheManager,TemplateEditor,QuestionBank}.tsx
    presenter/{PresenterShell,SlideRenderer,PresenterControls}.tsx
    escopos/{A4Document,ScopeTable,InvestmentSimulator,SignatureBlock}.tsx
    clientes/{ClientList,ClientDetailModal,AuditTrail}.tsx
    dashboard/{KpiCard,NicheDistributionChart,PipelineChart}.tsx
```

## Design tokens (extrato)
`:root` = dark (default). `.light-theme` sobrescreve. Todos os componentes usam `var(--bg-app)`, `var(--navy-surface)`, `var(--gold-accent)`, etc. Nada de cores hardcoded fora do `styles.css`.

Regras críticas:
- `html, body { overflow-x: hidden }`
- Kanban interno: `.kanban-scroll { overflow-x: auto; scrollbar-width: none }` + `::-webkit-scrollbar { display: none }`
- Coluna Kanban: `width: 280px; flex-shrink: 0`
- Tipografia fluida via `clamp()`
- `@media print`: força `background: white; color: black` no `.a4-document`

## Módulos — ordem de entrega
1. **Base**: tokens, shell, theme toggle sem FOUC, Dexie + seeds, stores, roteamento
2. **Kanban** (`/progresso`): 8 colunas, dnd-kit, cards, StageDeltaModal, hover-arrows, novo lead/cliente
3. **Templates** (`/templates`): CRUD nichos, banco de perguntas, CRUD templates com ponto de inserção
4. **Apresentador** (`/templates/$id/apresentar`): fullscreen API, injeção de slides, teclado, cronômetro
5. **Escopos** (`/escopos`): A4 imprimível, simulador de planos, ações
6. **Clientes** (`/clientes`): lista, ficha modal, trilha de auditoria
7. **Dashboard** (`/dashboard`): KPIs, gráficos (recharts)

## Riscos / trade-offs
- **Escopo enorme**: 6 módulos completos em uma entrega — priorizo funcionalidade sólida sobre polimento fino em cada tela; refino iterativo depois.
- **Sync Turso omitido**: local-first funciona 100%; sync fica como camada opcional futura (não bloqueia nada).
- **Print PDF**: `window.print()` gera PDF pelo diálogo do navegador — fidelidade excelente e zero dependências, mas depende do usuário clicar "Salvar como PDF". Alternativa (`html2pdf.js`) fica opcional.
- **Fullscreen API**: alguns navegadores/iframes bloqueiam — trato com fallback graceful (modo "quase-fullscreen" CSS).
- **Performance Kanban**: com centenas de cards o dnd-kit segura bem; virtualização fica para depois se necessário.
- **Next.js → TanStack Start**: adaptação transparente; nenhum recurso perdido, apenas `app/` vira `src/routes/`.

Vou implementar direto após sua aprovação — começando pela base (tokens + shell + theme sem FOUC + Dexie) e depois módulo por módulo em sequência.