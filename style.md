# MANUAL DE DESIGN SYSTEM & GUIA DE ESTILOS — SAAS MÉTODO V3

Este documento define o padrão visual oficial, o sistema de design tokens, paleta de cores, tipografia, animações, padrões de componentes UI e regras do gerador de folhas A4/PDF do **SaaS Método V3**.

---

## 1. IDENTIDADE VISUAL E CONCEITO

O **SaaS Método V3** adota uma estética **Dark Mode Luxo / High-End Corporate**, caracterizada por:
- Fundo ultra escuro profundo (`#08080a`).
- Cartões com efeito de vidro fosco (Glassmorphism sutil com superfícies `#131316` e `#1c1c21`).
- Acentos em **Dourado Imperial** (`#e0a94a`) para ações primárias, marcações e destaques de viabilidade.
- Tipografia de forte presença comercial (títulos em *Archivo Black* e corpo de texto legível em *Hind*).
- Animações fluidas com aceleração de GPU e tempos padronizados em milissegundos.

---

## 2. PALETA DE CORES E TOKENS DE ESTILO

O sistema oferece suporte nativo a **Dark Theme** (padrão) e **Light Theme**.

### 2.1. Tokens Globais (CSS Variables)

| Token | Dark Theme (Default) | Light Theme | Aplicação / Finalidade |
|---|---|---|---|
| `--bg-app` | `#08080a` | `#f4f2ee` | Fundo principal da aplicação |
| `--navy-surface` | `#131316` | `#ffffff` | Fundo de cartões, modais e barra lateral |
| `--navy-deep` | `#1c1c21` | `#edeae3` | Fundo de inputs, botões ghost e painéis afundados |
| `--surface-raised` | `#1a1a1e` | `#faf8f4` | Superfícies elevadas (tooltips, dropdowns) |
| `--gold-accent` | `#e0a94a` | `#a97722` | **Cor primária**, botões de ação e destaques |
| `--gold-accent-hover` | `#f2c274` | `#8d6015` | Estado de hover e gradientes brilhantes |
| `--border-card` | `rgba(255, 255, 255, 0.07)` | `rgba(13, 13, 15, 0.1)` | Bordas sutis de divisores e cartões |
| `--border-glass` | `rgba(224, 169, 74, 0.28)` | `rgba(169, 119, 34, 0.32)` | Bordas translúcidas com brilho dourado |
| `--text-main` | `#f4f2ee` | `#14141a` | Texto principal e títulos de alta relevância |
| `--slate-light` | `#97918a` | `#6b665e` | Textos secundários, metadados e rótulos |
| `--success` | `#4ade80` | `#15803d` | Status positivo, aprovações e lucros |
| `--danger` | `#f87171` | `#b91c1c` | Erros, alertas críticos e exclusões |
| `--warning` | `#e0a94a` | `#a16207` | Alertas de atenção e pendências |
| `--info` | `#7dd3fc` | `#1d4ed8` | Dicas, informativos e links neutros |

### 2.2. Sombras e Elevação

- **Sombra de Cartão (`--shadow-card`):** `0 1px 0 0 rgba(255, 255, 255, 0.04) inset, 0 18px 40px -24px rgba(0, 0, 0, 0.9)`
- **Sombra Dourada (`--shadow-gold`):** `0 18px 44px -20px rgba(224, 168, 74, 0.45)`

---

## 3. TIPOGRAFIA E HIERARQUIA VISUAL

| Categoria | Família Tipográfica | Peso | Classe / Uso |
|---|---|---|---|
| **Títulos / Display** | `Archivo Black`, `Hind`, sans-serif | 400 (único) | `.font-display` (letter-spacing: `-0.015em`) |
| **Texto Base / Corpo** | `Hind`, system-ui, sans-serif | 400, 500, 600, 700 | Corpo de páginas, descrições e formulários |
| **Números Financeiros** | `Hind` | 600 / 700 | `.num-tabular` (`font-variant-numeric: tabular-nums`) |
| **Rótulos Micro** | `Hind` | 600 (uppercase) | `.label-micro` (letter-spacing: `0.18em`, font-size: `0.625rem`) |

---

## 4. PADRÕES DE COMPONENTES UI (CSS UTILITIES)

### 4.1. Botões

- **Botão Primário Dourado (`.btn-gold`):**
  - Fundo: Gradiente linear 135deg (`#e0a94a` -> `#f2c274`)
  - Texto: `#0b0f1a` (Bold, 600)
  - Hover: Elevação de -2px, brilho leve e sombra dourada (`--shadow-gold`)
- **Botão Secundário / Transparente (`.btn-ghost`):**
  - Fundo: Transparente
  - Borda: 1px `var(--border-card)`
  - Hover: Fundo `var(--navy-deep)` e borda `var(--border-glass)`

### 4.2. Campos de Formulário (`.input-field`)

- Fundo: `var(--navy-deep)` (`#1c1c21`)
- Borda: 1px `var(--border-card)`
- Texto: `var(--text-main)` (`#f4f2ee`)
- Foco: Borda `var(--gold-accent)` (`#e0a94a`) e halo de 3px `rgba(224, 169, 74, 0.2)`

### 4.3. Cartões e Painéis

- **Glass Card (`.glass-card`):** Cartão com borda de 1px, fundo `var(--navy-surface)` e bordas arredondadas de `1rem`.
- **Panel Card (`.panel-card`):** Painel principal com raio expandido de `1.5rem`.
- **Efeito de Elevação (`.lift-card` / `.hover-lift`):** Ao passar o mouse, o cartão se eleva -4px e ativa a borda e sombra dourada.

---

## 5. SISTEMA DE ANIMAÇÃO E TRANSIÇÕES

### 5.1. Duração e Curvas de Aceleração

- **Tempos (`--dur-*`):**
  - Instantâneo: `80ms`
  - Rápido: `160ms`
  - Base: `240ms`
  - Lento: `360ms`
  - Muito Lento: `520ms`
- **Easing:** `cubic-bezier(0.22, 1, 0.36, 1)` (Transição suave e natural)

### 5.2. Animações Principais

- `.animate-fade-in`: Entrada suave subindo 8px com fade.
- `.animate-bounce-in`: Pop-in elástico para modais e notificações.
- `.animate-tab-in`: Suavização com leve desfoque (`blur(3px) -> blur(0)`).
- `.stagger-children`: Animação em cascata sequencial para listas e grids de cartões.
- `.mv3-logo`: Logotipo da sidebar com respiração de luz de 3.6s e brilho em anel cônico.

---

## 6. PALETA DE CORES DAS FOLHAS DE ESCOPO A4 E PDF

Para garantir fidelidade absoluta ao exportar propostas e planilhas em PDF (A4 Retrato), o escopo HTML utiliza uma paleta corporativa de prestígio sobre **fundo branco puro (`#ffffff`)**:

| Elemento do Documento A4 | Cor Hexadecimal | Descrição / Uso |
|---|---|---|
| **Fundo da Folha** | `#ffffff` | Fundo branco limpo corporativo |
| **Deep Navy (Títulos Principais)** | `#0b1325` | Molduras, títulos principais, cabeçalho de tabela e bordas |
| **Accent Gold (Marcações e ROI)** | `#c5a880` | Moldura externa da folha A4, títulos de seções e box de ROI |
| **Slate Gray (Metadados & Rótulos)** | `#475569` | Rótulos secundários, datas, subtítulos e linhas de preenchimento |
| **Dark Slate (Texto das Entregas)** | `#334155` | Texto descritivo das linhas de entrega e itens da tabela |
| **Fundo de Destaque / Zebrado** | `#f8fafc` / `#f1f5f9` | Linhas de setup e caixa de percepção de ROI |

---

## 7. REGRAS PARA NOVOS COMPONENTES E PÁGINAS

1. **Evitar Cores Genéricas:** Nunca utilize `red`, `blue`, `green` ou `gray` puros do navegador. Utilize sempre as variáveis semânticas ou Tailwind com a paleta V3.
2. **Priorizar Interatividade Tátil:** Adicione a classe `.press` ou `.tap` em elementos clicáveis para resposta visual imediata no toque/clique.
3. **Mantenha os Textos Financeiros Formatados:** Aplique a classe `.num-tabular` em qualquer célula ou valor em R$ para alinhamento vertical dos dígitos.
4. **Respeite a Responsividade:** As tabelas e seletores de canal devem possuir scroll horizontal interno (`.scrollbar-hidden` ou `.kanban-scroll`) em telas pequenas para evitar quebra de layout.
