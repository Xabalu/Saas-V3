# Relatório — Fase D: Relacionamento (WhatsApp, Google Calendar, NPS)

> Gerado em 08/08/2026 a partir do código real do projeto (sem inferência).
> Escopo: **Fase D** do plano Florence — o que foi implementado, como usar,
> e o que **não** foi implementado (limite honesto da V1).

---

## 1. Resumo executivo

A Fase D entregou **3 blocos de funcionalidade de relacionamento com o cliente**:

| Bloco | O que faz | Status |
|---|---|---|
| **WhatsApp** | Envio padronizado via **link `wa.me`** + 7 modelos de mensagem + registro no histórico | ✅ V1 honesta |
| **Google Calendar** | Link de criação de evento na conta logada do usuário | ✅ V1 honesta |
| **NPS** | Pesquisa de satisfação (0–10) + cálculo de NPS + alerta "NPS pendente" | ✅ Implementado |

**Resposta direta às suas perguntas:**

1. **"Posso conectar o WhatsApp?"** → **Não há API conectada.** A V1 usa o link `wa.me/55...` que abre a conversa no WhatsApp do próprio navegador/dispositivo (sem credencial, sem token, sem custo). Você **não conecta** nada — basta o cliente ter número cadastrado na ficha técnica.
2. **"Como uso?"** → Fluxo em 3 passos (seção 4 abaixo).
3. **"Implementamos envio automático de pendência?"** → **Não.** Nada é enviado automaticamente. Há **alertas automáticos de risco** (painel "Operação em Risco" no Dashboard) que *sinalizam* pendências (renovação vencida, SLA de upsell, NPS pendente, inatividade) — mas o envio do WhatsApp é sempre **manual**, com 1 clique por cliente.

---

## 2. O que exatamente foi implementado (por arquivo)

### 2.1 WhatsApp — `src/lib/whatsapp.ts` (funções puras)

- **`getClientWhatsapp(c)`** — extrai o telefone do cliente, priorizando `whatsapp` e caindo para `accountData.interlocutorWhatsapp`; remove tudo que não é dígito.
- **`buildWhatsAppLink(phone, text)`** — monta o link `https://wa.me/55<numero>?text=<mensagem%20codificada>`.
- **7 modelos de mensagem** (`WHATSAPP_TEMPLATES`), cada um com pré-campo preenchido com dados do cliente:
  1. `remarcacao` — Remarcação de reunião
  2. `convite_r1` — Convite Reunião 1 (Diagnóstico)
  3. `convite_r2` — Convite Reunião 2 (Proposta)
  4. `ativacao` — Confirmação de ativação
  5. `upsell` — Oferta de upsell
  6. `renovacao` — Aviso de renovação (usa a data de `accountData.renewalDate`)
  7. `nps` — Pesquisa de satisfação (NPS)
- **`applyTemplate(key, ctx)`** — aplica o modelo ao contexto (cliente + data da reunião/renovação).
- **`formatMeetingText()`** — transforma data de reunião em texto humano pt-BR ("14/08 às 10:30").
- **`renewalDueText()`** — data de renovação em texto amigável.
- **⚠️ V2 (API WhatsApp Business / OAuth)** — documentada como *intenção* nos comentários (`docs/whatsapp-v2.md`), mas o arquivo `docs/whatsapp-v2.md` **não existe** no projeto. **Não há envio de API.**

### 2.2 WhatsAppModal — `src/components/whatsapp-modal.tsx` (UI)

- Modal com: seletor de modelo → **textarea editável** → botão **"Abrir no WhatsApp"** (link `wa.me`).
- Botão **"Registrar envio"** grava no histórico do cliente (`client_history`) uma entrada `action: "WhatsApp: <templateKey>"` com `delta { template, phone }`.
- Abre por cima da remarcação de reunião (dashboard) ou a partir do card de cliente.

### 2.3 Google Calendar — `src/lib/meeting-utils.ts`

- **`buildCalendarLink({ title, start, durationMin, details })`** — gera link de criação de evento no Google Calendar da **conta logada do usuário** (sem OAuth, sem sync 2-way). O usuário confirma no próprio Google.
- **`parseMeetingItem()`** — normaliza datas de reunião (ISO e formato BR) → objeto `NormalizedMeeting` (usado no calendário kanban e no WhatsAppModal).
- **⚠️ V2 (sync 2-way / API)** — referenciada nos comentários (`docs/google-calendar-v2.md`), mas o arquivo **não existe**. Sem API.

### 2.4 NPS — `src/lib/nps.ts` + `src/components/nps-modal.tsx`

- **`npsBucket(score)`** — classifica 9–10 promotor / 7–8 neutro / ≤6 detrator.
- **`computeNps(results)`** — NPS = (promotores − detratores) / total × 100.
- **`computeNpsStats()`** — estatísticas (média, contagens).
- **`NpsModal`** — modal compartilhado (nota 0–10 + comentário), salva em `accountData.nps` (`{ score, comment, at }`) e registra `history action: "NPS registrado: <score>"`.
- **CTA `nps_due`** — ver seção 3.

### 2.5 Alertas de risco (ligação com churn/pendência) — `src/lib/churn.ts`

- **`computeChurnAlerts(clients)`** — motor puro que deriva alertas dos clientes:
  1. `upsell_stale` — SLA de upsell estourado (crítica)
  2. `renewal_due` — Renovação vencida (crítica) / em breve ≤30d (alta)
  3. `inactive_30d` — Sem atividade há >30 dias (média)
  4. `missing_account` — Ficha técnica incompleta (info)
  5. **`nps_due`** — Cliente ativo há >30 dias sem NPS (info) → liga com a F9
- **`countCritical(alerts)`** — contagem p/ o badge do sidebar.
- **`ChurnAlertsPanel`** (dashboard) — painel "Operação em Risco". Clique no alerta `nps_due` abre o NpsModal direto; os demais navegam para a ficha do cliente.

### 2.6 Timeline / audit log — `src/components/client-timeline.tsx` + `src/lib/history-format.ts`

- **`ClientTimeline`** — exibe o histórico de movimentações do cliente com marcador colorido por tipo de ação (WhatsApp = verde, NPS = azul, Ativação = verde-ok, move = dourado/vermelho).
- **`actionLabel` / `formatHistoryDelta`** — traduzem ações cruas e deltas em texto humano (ex.: "Reunião remarcada (Diagnóstico (R1)) para 14/08 às 10:30").

### 2.7 Persistência

- **`updateClient` com `newHistory`** (`src/lib/server-db.ts` + `src/hooks/use-turso.ts`) — toda ação da Fase D (WhatsApp, NPS, ativação, remarcação) escreve no `client_history` e no `account_data`. `useUpdateClient()` invalida as queries automaticamente.

---

## 3. O que NÃO foi implementado (honestidade da V1)

| Recurso | Status |
|---|---|
| Envio automático de mensagens / pendências (bot, agendamento, cron) | ❌ Não existe |
| API WhatsApp Business (token, número oficial, envio programático) | ❌ V2 documentada apenas em comentário |
| API Google Calendar (sync 2-way, criação automática de evento) | ❌ V2 documentada apenas em comentário |
| Automação de lembrete de reunião antes do horário | ❌ Não existe |
| Disparo automático de NPS após 30 dias | ❌ Existe só o *alerta visual* `nps_due` no painel de risco |

---

## 4. Como usar (passo a passo)

### WhatsApp
1. Cadastre o número do cliente na ficha técnica (campo **WhatsApp** — ou `interlocutorWhatsapp`).
2. Abra o modal: **card do cliente → ícone do WhatsApp** (ou na remarcação do dashboard).
3. Escolha o **modelo** → **edite a mensagem** se quiser → **"Abrir no WhatsApp"** (abre o wa.me no navegador) → clique em **"Registrar envio"** para ficar gravado na timeline do cliente.

### Google Calendar
1. No calendário kanban do dashboard, cada card tem o botão **"Calendário"**.
2. Ele abre o Google Calendar já com o evento preenchido (título, data, 1h). Você só confirma.

### NPS
1. **Dashboard → painel "Operação em Risco"** → alerta **"NPS pendente"** abre a pesquisa direto.
2. Ou: **card do cliente → ícone de NPS**.
3. Registre a nota 0–10 (+ comentário) → fica salvo em `account_data.nps` e na timeline.

### Alertas de risco
- O painel "Operação em Risco" aparece no Dashboard **automaticamente** quando há alertas. Nada de envio: só sinalização + navegação rápida.

---

## 5. Mapa rápido de arquivos

| Arquivo | Papel |
|---|---|
| `src/lib/whatsapp.ts` | Templates + link wa.me (puro) |
| `src/components/whatsapp-modal.tsx` | Modal de envio/registro |
| `src/lib/meeting-utils.ts` | Reuniões normalizadas + link Google Calendar |
| `src/components/nps-modal.tsx` | Pesquisa NPS compartilhada |
| `src/lib/nps.ts` | Cálculo NPS (puro) |
| `src/lib/churn.ts` | Alertas de risco incl. `nps_due` |
| `src/components/client-timeline.tsx` | Audit log por cliente |
| `src/lib/history-format.ts` | Tradução de ações do histórico |
| `src/routes/dashboard.tsx` | Kanban + Calendário + WhatsApp + painel de risco + NPS |
| `src/routes/clientes.tsx` | Card V3 + modais + timeline |
| `src/hooks/use-turso.ts` | Hooks de query/mutation |

---

## 6. Conclusão

A Fase D está **funcional e honesta**: o relacionamento com o cliente é apoiado por **links e registros**, não por envio automático. Se o próximo passo for **envio real de WhatsApp**, ele exige decidir entre (a) **API WhatsApp Business** (número oficial, requer conta Meta/WhatsApp Business, custo por conversa) ou (b) **WhatsApp Web + automação de navegador** (frágil e contra as políticas do WhatsApp). Não recomendo iniciar isso sem definir o provedor — hoje o fluxo manual cobre o dia a dia sem nenhuma credencial.
