import type { PlanoComercial } from "@/lib/db";
import { brlRaw as brl } from "@/lib/utils/currency";

/* ============================================================
   DOCUMENTO EDITÁVEL DO PLANO (folha A4)
   Cada bloco de texto da folha vira um campo editável.
   ============================================================ */

export interface PlanDocLine {
  id: string;
  title: string;
  body: string;
}

export interface PlanDocRow {
  id: string;
  item: string;
  freq: string;
  det: string;
  valor: number;
}

export interface PlanDoc {
  headerTitle: string;
  headerSubtitle: string;
  labelNivel: string;
  labelData: string;
  labelStatus: string;
  labelRef: string;
  docTitle: string;
  clienteLabel: string;
  focoTitle: string;
  foco: string;
  entregasLabel: string;
  lines: PlanDocLine[];
  mesaLabel: string;
  colItem: string;
  colFreq: string;
  colDet: string;
  colValor: string;
  rows: PlanDocRow[];
  insightTitle: string;
  insight: string;
  footerLeft: string;
  footerRight: string;
}

const uid = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : String(Math.random()).slice(2);

export function focoEstrategicoPadrao(p: PlanoComercial): string {
  if (p.variant === "google")
    return "Dominar estrategicamente a presença digital da empresa, capturando clientes com intenção real de compra no Google no momento exato da decisão, através de campanhas de Rede de Pesquisa, Performance Max e Display.";
  if (p.variant === "meta")
    return "Dominar estrategicamente a presença da empresa no Instagram e Facebook, despertando o desejo de consumo através de conteúdo pago, remarketing e campanhas de conversão altamente segmentadas.";
  return "Dominar estrategicamente a presença digital da empresa, capturando clientes com intenção real de compra no Google e despertando o desejo de consumo através do Instagram e Facebook.";
}

export function buildDefaultDoc(p: PlanoComercial): PlanDoc {
  const hasGoogle = p.variant !== "meta";
  const hasMeta = p.variant !== "google";
  const verbaTotal = p.combustivelGoogle + p.combustivelMeta;

  const detalheCombustivel =
    p.variant === "absoluto"
      ? `Direto p/ Plataformas (${brl(p.combustivelGoogle)} Google / ${brl(p.combustivelMeta)} Meta)`
      : p.variant === "google"
        ? `Direto p/ Google Ads (${brl(p.combustivelGoogle)})`
        : `Direto p/ Meta Ads (${brl(p.combustivelMeta)})`;

  return {
    headerTitle: "ESCOPO TÉCNICO ESTRUTURAL",
    headerSubtitle: "Planejamento Tático de Engenharia de Tráfego",
    labelNivel: "Nível de Acesso:",
    labelData: "Data de Emissão:",
    labelStatus: "Status do Documento:",
    labelRef: "Referência:",
    docTitle: `${p.name.toUpperCase()} — ${p.subtitle.toUpperCase()}`,
    clienteLabel: "Cliente:",
    focoTitle: "Foco Estratégico:",
    foco: focoEstrategicoPadrao(p),
    entregasLabel: "Detalhamento das Linhas de Entrega",
    lines: [
      {
        id: uid(),
        title: "Engenharia de Tráfego:",
        body:
          "Planejamento, configuração, calibração e gestão contínua integrada" +
          (hasGoogle && hasMeta
            ? " dos dois maiores ecossistemas de aquisição de clientes do ambiente digital (Google Ads + Meta Ads)."
            : hasGoogle
              ? " do ecossistema Google Ads (Rede de Pesquisa, Performance Max e Display)."
              : " do ecossistema Meta Ads (Instagram, Facebook, Stories, Reels e Rede de Audiência)."),
      },
      {
        id: uid(),
        title: "Cerca Eletrônica:",
        body:
          "Campanhas de presença contínua e reengajamento estratégico entre plataformas. Potenciais clientes que acessarem sua página serão impactados repetidamente por meio de remarketing inteligente" +
          (hasMeta ? " no Instagram e Facebook" : "") +
          (hasGoogle
            ? ", enquanto usuários que interagirem nas redes sociais permanecerão sendo impactados na Rede de Display do Google."
            : "."),
      },
      {
        id: uid(),
        title: "Blindagem Comercial:",
        body:
          "Auditoria contínua e negativação estratégica de termos irrelevantes no Google, combinadas com segmentação geográfica e comportamental no Meta, reduzindo desperdícios e concentrando o investimento em públicos com maior potencial comercial.",
      },
      {
        id: uid(),
        title: "Infraestrutura Técnica:",
        body:
          "Otimização estratégica do Google Perfil de Empresa para fortalecimento da presença local e posicionamento de destaque no Google Mapas. Implantação ou reestruturação de uma Landing Page Comercial V3, preparada para conversão, rastreamento preciso e coleta de métricas comerciais. Auditoria técnica, saneamento dos ativos digitais e reestruturação completa do ecossistema comercial da Meta (Fanpage, Gerenciador de Negócios, Instagram, WhatsApp Business) e estrutura técnica de contingência. Propriedade Vitalícia: executamos toda a criação e configuração técnica sem custos extras de mão de obra. As taxas de registro e hospedagem são faturadas diretamente em nome da sua empresa, garantindo que todo o ecossistema digital permaneça sob sua propriedade exclusiva.",
      },
      {
        id: uid(),
        title: "Combustível Operacional:",
        body:
          `Distribuição Recomendada: investimento operacional recomendado de ${brl(verbaTotal)} por mês` +
          (hasGoogle && hasMeta
            ? `, sendo ${brl(p.combustivelGoogle)} destinados ao Google Ads e ${brl(p.combustivelMeta)} ao Meta Ads.`
            : hasGoogle
              ? " destinados integralmente ao Google Ads."
              : " destinados integralmente ao Meta Ads.") +
          " Pagamento Direto: pago por você diretamente às plataformas via PIX, boleto ou cartão. Nenhum centavo do investimento em anúncios passa por nossas mãos. Gestão do Fluxo de Caixa: possibilidade de abastecer o investimento em anúncios em até duas etapas mensais, preservando o fluxo de caixa da empresa.",
      },
    ],
    mesaLabel: "Mesa de Investimento & Precificação Oficial",
    colItem: "Item / Serviço",
    colFreq: "Frequência",
    colDet: "Detalhamento",
    colValor: "Valor",
    rows: [
      {
        id: uid(),
        item: "Infraestrutura Estrutural (Setup Inicial)",
        freq: "Taxa Única",
        det: "Configuração Completa de Ativos e LP",
        valor: p.setup,
      },
      {
        id: uid(),
        item: "Assessoria de Gestão e Engenharia V3",
        freq: "Mensal",
        det: p.multi
          ? "Até 10 Peças / Cerca Eletrônica (5 por plataforma)"
          : "Até 6 Peças / Cerca Eletrônica (3 por plataforma)",
        valor: p.assessoria,
      },
      { id: uid(), item: "Combustível Operacional Mínimo Sugerido", freq: "Mensal", det: detalheCombustivel, valor: verbaTotal },
      {
        id: uid(),
        item: "Mesa Corrente Mínima (Assessoria + Verba Mínima)",
        freq: "Recorrente",
        det: "Tráfego Ativo Integrado",
        valor: p.price,
      },
    ],
    insightTitle: "Percepção de Negócio:",
    insight:
      "Com apenas ____ novos clientes fechados através do Método V3, todo o ecossistema comercial se paga integralmente. A partir da venda número ____ + 1, todo o faturamento restante se torna lucro líquido puro no seu caixa.",
    footerLeft: "Engenharia de Vendas Método V3 — Todos os direitos reservados.",
    footerRight: "Documento Gerado Oficialmente via SaaS CRM",
  };
}

/** Garante um documento completo mesmo em planos antigos/parciais. */
export function resolveDoc(p: PlanoComercial): PlanDoc {
  const base = buildDefaultDoc(p);
  const doc = p.doc;
  if (!doc) return base;
  return {
    ...base,
    ...doc,
    lines: doc.lines?.length ? doc.lines.map((l, i) => ({ id: l.id ?? `l${i}`, title: l.title ?? "", body: l.body ?? "" })) : base.lines,
    rows: doc.rows?.length
      ? doc.rows.map((r, i) => ({ id: r.id ?? `r${i}`, item: r.item ?? "", freq: r.freq ?? "", det: r.det ?? "", valor: Number(r.valor) || 0 }))
      : base.rows,
  };
}

export const newLine = (): PlanDocLine => ({ id: uid(), title: "Novo Bloco:", body: "Descreva a entrega técnica deste bloco." });
export const newRow = (): PlanDocRow => ({ id: uid(), item: "Novo Item", freq: "Mensal", det: "Detalhamento", valor: 0 });
