import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Home,
  KanbanSquare,
  FileText,
  BookOpen,
  MonitorPlay,
  Sun,
  Moon,
  User,
  Users,
  Sparkles,
  PanelLeftOpen,
  ChevronRight,
  Presentation,
  Eye,
  EyeOff,
  Settings,
  BarChart3,
} from "lucide-react";

import "../styles.css";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { useThemeStore } from "../lib/stores/theme-store";
import { useOperatorStore } from "../lib/stores/operator-store";
import { usePrivacyStore, configureAutoReenable } from "../lib/stores/privacy-store";
import { useSettingsStore } from "../lib/stores/settings-store";
import { AppDialogsProvider } from "../components/app-dialogs";
import { useClients } from "../hooks/use-turso";
import { computeChurnAlerts, countCritical } from "../lib/churn";

const ASSET_VERSION = "1";

const NO_FOUC = `(function(){try{var t=localStorage.getItem('mv3-theme')||'dark';if(t==='light')document.documentElement.classList.add('light-theme');var c=localStorage.getItem('mv3-sidebar');if(c==='1')document.documentElement.classList.add('sidebar-collapsed');}catch(e){}})();`;

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-7xl font-bold text-[color:var(--gold-accent)]">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Página não encontrada</h2>
        <p className="mt-2 text-sm text-[color:var(--slate-light)]">O recurso que você procura não existe.</p>
        <div className="mt-6">
          <Link to="/" className="btn-gold inline-flex">Voltar ao início</Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  useEffect(() => { reportLovableError(error, { boundary: "tanstack_root_error_component" }); }, [error]);
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold">Algo deu errado</h1>
        <p className="mt-2 text-sm text-[color:var(--slate-light)]">Tente recarregar a página.</p>
        <div className="mt-6 flex justify-center gap-2">
          <button onClick={() => { router.invalidate(); reset(); }} className="btn-gold">Tentar novamente</button>
          <a href="/" className="btn-ghost">Início</a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "SaaS Método V3 — Sistema Comercial PAI" },
      { name: "description", content: "CRM comercial com pipeline Kanban, apresentador ao vivo e gerador de escopos." },
      { property: "og:title", content: "SaaS Método V3" },
      { property: "og:description", content: "Pipeline, apresentador e propostas em um só lugar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "theme-color", content: "#16181d" },
      { name: "apple-mobile-web-app-title", content: "Método V3" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
    ],
    links: [
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Archivo+Black&family=Hind:wght@300;400;500;600;700&display=swap" },
      { rel: "icon", href: `/favicon.ico?v=${ASSET_VERSION}`, sizes: "32x32" },
      { rel: "icon", href: `/favicon.svg?v=${ASSET_VERSION}`, type: "image/svg+xml" },
      { rel: "apple-touch-icon", href: `/apple-touch-icon.png?v=${ASSET_VERSION}` },
      { rel: "manifest", href: `/site.webmanifest?v=${ASSET_VERSION}` },
    ],
    scripts: [{ children: NO_FOUC }],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head><HeadContent /></head>
      <body suppressHydrationWarning>{children}<Scripts /></body>
    </html>
  );
}

const NAV_TOP = [{ to: "/dashboard", label: "Visão Geral", icon: Home }] as const;
const NAV_EXTERNO = [
  { to: "/progresso", label: "Leads V3", icon: KanbanSquare, badge: "Pipeline" },
  { to: "/clientes", label: "Clientes V3", icon: Users, badge: "Ativos" },
  { to: "/apresentar", label: "Modo Palco", icon: Presentation, badge: "Ao vivo" },
] as const;

/** Badge dinâmico para o item "Clientes V3": alertas críticos/altos de churn. */
function useChurnBadge() {
  const { data: clients = [] } = useClients();
  const count = useMemo(() => countCritical(computeChurnAlerts(clients)), [clients]);
  return count > 0 ? String(count) : null;
}
const NAV_INTERNO = [
  { to: "/escopos", label: "Propostas V3", icon: FileText },
  { to: "/nichos", label: "Nichos V3", icon: BookOpen },
  { to: "/templates", label: "Templates V3", icon: MonitorPlay },
  { to: "/relatorios", label: "Relatórios V3", icon: BarChart3 },
] as const;
const NAV_SISTEMA = [{ to: "/configuracoes", label: "Configurações", icon: Settings }] as const;

const ROUTE_TITLES: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/progresso": "Funil de Leads V3",
  "/escopos": "Gerador de Escopos V3",
  "/nichos": "Banco de Nichos",
  "/templates": "Biblioteca de Templates",
  "/clientes": "Clientes V3 — Gestão de Contas",
  "/configuracoes": "Configurações",
  "/relatorios": "Relatórios V3",
};

function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  return (
    <aside
      aria-label="Navegação principal"
      className={`fixed inset-y-0 left-0 z-30 flex flex-col border-r border-[color:var(--border-card)] bg-[color:var(--bg-app)] transition-[width] duration-300 ${collapsed ? "w-[76px]" : "w-[256px]"}`}
      style={{ transitionTimingFunction: "var(--ease-emphasized)" }}
    >

      <div className="flex items-center gap-3 px-4 py-5">
        <div className="mv3-logo grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-[color:var(--gold-accent)] to-[color:var(--gold-accent-hover)] font-display text-[#0d0d0f]">
          <span className="relative z-[1] text-[13px]">V3</span>
        </div>
        {!collapsed && (
          <div className="min-w-0 animate-slide-in-left">
            <div className="font-display text-[15px] uppercase leading-none tracking-tight text-[color:var(--gold-accent)]">
              Método V3
            </div>
            <div className="mt-1 text-[10px] uppercase tracking-[0.24em] text-[color:var(--slate-light)]">Sistema Comercial</div>
          </div>
        )}
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-2 space-y-4 scrollbar-hidden">
        <SidebarGroup items={NAV_TOP} collapsed={collapsed} />
        <SidebarSection label="Fluxo Externo" collapsed={collapsed} />
        <SidebarGroup items={NAV_EXTERNO} collapsed={collapsed} dynamicBadges={{ "/clientes": useChurnBadge() }} />
        <SidebarSection label="Fluxo Interno" collapsed={collapsed} />
        <SidebarGroup items={NAV_INTERNO} collapsed={collapsed} />
        <SidebarSection label="Sistema" collapsed={collapsed} />
        <SidebarGroup items={NAV_SISTEMA} collapsed={collapsed} />
      </nav>

      {!collapsed && (
        <div className="mx-3 mb-3 rounded-2xl border border-[color:var(--border-card)] bg-[color:var(--surface-raised)] p-4">
          <div className="flex items-center gap-2">
            <span className="inline-block size-1.5 rounded-full bg-[color:var(--success)] animate-live-dot" />
            <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--gold-accent)]">Sessão ativa</span>
          </div>
          <div className="mt-1 text-[10px] text-[color:var(--slate-light)]">Conectado ao banco Turso — leitura e gravação em nuvem.</div>
        </div>
      )}

      <div className="border-t border-[color:var(--border-card)] p-2">
        <button
          onClick={onToggle}
          className="tap tip flex w-full items-center justify-center rounded-xl p-2 text-[color:var(--slate-light)] hover:bg-[color:var(--navy-deep)] hover:text-[color:var(--gold-accent)]"
          aria-label={collapsed ? "Expandir menu" : "Recolher menu"}
          aria-expanded={!collapsed}
          data-tip={collapsed ? "Expandir menu" : "Recolher menu"}
        >
          <span className="inline-block transition-transform duration-300" style={{ transform: collapsed ? "rotate(0deg)" : "rotate(180deg)" }}>
            <PanelLeftOpen className="size-4" />
          </span>
        </button>
      </div>

    </aside>
  );
}

function SidebarSection({ label, collapsed }: { label: string; collapsed: boolean }) {
  if (collapsed) return <div className="mx-3 border-t border-[color:var(--border-card)]" />;
  return <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-[0.24em] text-[color:var(--slate-light)]/70">{label}</div>;
}

function SidebarGroup({
  items,
  collapsed,
  dynamicBadges,
}: {
  items: readonly { to: string; label: string; icon: any; badge?: string }[];
  collapsed: boolean;
  /** Badges dinâmicos por rota — sobrescreve o badge estático quando presente. */
  dynamicBadges?: Record<string, string | null>;
}) {
  return (
    <ul className="space-y-1" role="list">
      {items.map(({ to, label, icon: Icon, badge }) => {
        const effectiveBadge = to in (dynamicBadges ?? {}) ? dynamicBadges![to] : badge;
        return (
          <li key={to}>
            <Link
              to={to}
              aria-label={collapsed ? label : undefined}
              data-tip={collapsed ? label : undefined}
              className={`mv3-nav-item group flex items-center gap-3 rounded-xl text-sm font-medium text-[color:var(--slate-light)] ${collapsed ? "justify-center px-2 py-3 tip" : "px-3 py-2.5"}`}
              activeProps={{ className: "active", "aria-current": "page" }}
            >
              <Icon className="mv3-nav-icon size-[18px] shrink-0" />
              {!collapsed && (
                <>
                  <span className="flex-1 truncate">{label}</span>
                  {effectiveBadge ? (
                    <span
                      className={
                        to === "/clientes"
                          ? "rounded-md border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-rose-400"
                          : "rounded-md border border-[color:var(--border-glass)] bg-[color:var(--gold-accent)]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[color:var(--gold-accent)]"
                      }
                    >
                      {effectiveBadge}
                    </span>
                  ) : (
                    <span className="mv3-nav-dot" />
                  )}
                </>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}


function TopBar({ onToggleSidebar }: { onToggleSidebar: () => void }) {
  const { theme, toggle } = useThemeStore();
  const privacy = usePrivacyStore((s) => s.privacy);
  const countdown = usePrivacyStore((s) => s.countdown);
  const togglePrivacy = usePrivacyStore((s) => s.toggle);
  const operator = useOperatorStore((s) => s.operator);
  const operators = useOperatorStore((s) => s.operators);
  const setOperator = useOperatorStore((s) => s.setOperator);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const title = ROUTE_TITLES[pathname] ?? "";
  const isDashboard = pathname === "/dashboard" || pathname === "/";

  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-[color:var(--border-card)] bg-[color:var(--bg-app)]/70 px-4 py-3 backdrop-blur-xl md:px-6">
      <button onClick={onToggleSidebar} className="tap grid size-9 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:bg-[color:var(--navy-deep)] hover:text-[color:var(--text-main)] md:hidden" aria-label="Abrir menu">
        <PanelLeftOpen className="size-4" />
      </button>

      <nav className="flex min-w-0 items-center gap-2 text-sm" aria-label="Trilha de navegação">
        <Link to="/dashboard" className="link-underline text-[color:var(--slate-light)] transition-colors duration-200 hover:text-[color:var(--text-main)]">Dashboard</Link>
        {!isDashboard && title && (
          <>
            <ChevronRight className="size-3.5 text-[color:var(--slate-light)]" aria-hidden="true" />
            <span aria-current="page" className="truncate font-semibold text-[color:var(--gold-accent)]">{title}</span>
          </>
        )}
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <div className="hidden items-center gap-2 rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] px-3 py-1.5 transition-colors duration-200 hover:border-[color:var(--border-glass)] sm:flex">
          <User className="size-3.5 text-[color:var(--slate-light)]" aria-hidden="true" />
          <label htmlFor="mv3-operador" className="text-xs text-[color:var(--slate-light)]">Operador:</label>
          <select id="mv3-operador" value={operator} onChange={(e) => setOperator(e.target.value)} className="cursor-pointer bg-transparent text-xs font-semibold text-[color:var(--text-main)]">
            {operators.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        </div>
        <div className="hidden items-center gap-1.5 rounded-md border border-[color:var(--border-glass)] bg-gradient-to-br from-[color:var(--gold-accent)]/10 to-transparent px-3 py-1.5 md:flex">
          <Sparkles className="size-3.5 text-[color:var(--gold-accent)]" aria-hidden="true" />
          <span className="text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Mesa V3</span>
        </div>
        <button
          onClick={togglePrivacy}
          aria-pressed={privacy}
          className={`tap tip tip-below relative grid size-9 place-items-center rounded-md border transition-colors ${
            privacy
              ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/15 text-[color:var(--gold-accent)]"
              : "border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:bg-[color:var(--navy-deep)] hover:text-[color:var(--gold-accent)]"
          }`}
          aria-label={privacy ? "Desativar Modo Cliente" : "Ativar Modo Cliente"}
          data-tip={privacy ? "Modo Cliente ativo (Ctrl+Shift+P)" : "Modo Cliente (Ctrl+Shift+P)"}
        >
          {privacy ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          {!privacy && countdown > 0 && (
            <span className="absolute -bottom-1 -right-1 grid min-w-[16px] place-items-center rounded-full bg-[color:var(--gold-accent)] px-1 text-[9px] font-bold text-[#0d0d0f]">
              {countdown}
            </span>
          )}
        </button>
        <button
          onClick={toggle}
          className="tap tip tip-below grid size-9 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:bg-[color:var(--navy-deep)] hover:text-[color:var(--gold-accent)]"
          aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
          data-tip={theme === "dark" ? "Tema claro" : "Tema escuro"}
        >
          <span className="icon-spin-hover inline-block">{theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}</span>
        </button>
        <Link
          to="/configuracoes"
          className="tap tip tip-below grid size-9 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:bg-[color:var(--navy-deep)] hover:text-[color:var(--gold-accent)]"
          aria-label="Configurações"
          data-tip="Configurações"
          activeProps={{ className: "!border-[color:var(--gold-accent)] !text-[color:var(--gold-accent)]" }}
        >
          <span className="icon-spin-hover inline-block"><Settings className="size-4" /></span>
        </Link>

      </div>

    </header>
  );
}

const qc = new QueryClient();

function RouteProgress() {
  const isLoading = useRouterState({ select: (s) => s.isLoading || s.status === "pending" });
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    // Só exibe a barra quando a navegação realmente demora: evita o "piscar"
    // que dá a sensação de recarregamento do sistema em transições instantâneas.
    if (isLoading) {
      const t = setTimeout(() => setVisible(true), 180);
      return () => clearTimeout(t);
    }
    setVisible(false);
    return;
  }, [isLoading]);
  if (!visible) return null;
  return (
    <div className="route-progress" role="progressbar" aria-label="Carregando" aria-busy="true">
      <div className="route-progress__bar" />
    </div>
  );
}

function RootComponent() {
  const { init } = useThemeStore();
  const initOp = useOperatorStore((s) => s.init);
  const initPrivacy = usePrivacyStore((s) => s.init);
  const privacy = usePrivacyStore((s) => s.privacy);
  const togglePrivacy = usePrivacyStore((s) => s.toggle);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  // Rotas de palco: sem sidebar, sem breadcrumb, sem nada do CRM.
  const isStage = pathname.startsWith("/apresentacao");

  const settings = useSettingsStore();
  const router = useRouter();
  const [askStage, setAskStage] = useState(false);

  useEffect(() => {
    initPrivacy();
    settings.init();
  }, [initPrivacy]);

  // Mantém o religamento automático do Modo Cliente sincronizado com as Configurações.
  useEffect(() => {
    configureAutoReenable(settings.clientModeAutoReenable, settings.clientModeDelay);
  }, [settings.clientModeAutoReenable, settings.clientModeDelay]);

  // Comportamento de abertura: Modo Cliente ligado + preferência de Modo Palco.
  useEffect(() => {
    if (!settings.loaded) return;
    let done = false;
    try {
      done = sessionStorage.getItem("mv3-startup") === "1";
      sessionStorage.setItem("mv3-startup", "1");
    } catch {}
    if (done) return;
    if (settings.clientModeOnStartup) usePrivacyStore.getState().setPrivacy(true);
    // Só pergunta pelo Modo Palco quando a sessão começa na home/dashboard —
    // em deep links (ex.: /templates) o modal bloqueava toda a interação.
    const isEntryRoute = pathname === "/" || pathname === "/dashboard";
    if (!isEntryRoute) return;
    if (settings.startupStage === "always") router.navigate({ to: "/apresentar" });
    else if (settings.startupStage === "ask") setAskStage(true);
  }, [settings.loaded]);


  // Atalho global do Modo Cliente
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.shiftKey && (e.key === "P" || e.key === "p")) {
        e.preventDefault();
        togglePrivacy();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [togglePrivacy]);


  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    init();
    initOp();
    try {
      setCollapsed(localStorage.getItem("mv3-sidebar") === "1");
    } catch {}
  }, [init, initOp]);

  // Fecha o drawer mobile com Esc (navegação por teclado completa)
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setMobileOpen(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileOpen]);

  // Fecha o drawer ao trocar de rota
  useEffect(() => { setMobileOpen(false); }, [pathname]);

  const toggleCollapsed = () => {
    setCollapsed((v) => {
      const next = !v;
      try { localStorage.setItem("mv3-sidebar", next ? "1" : "0"); } catch {}
      return next;
    });
  };

  if (isStage) {
    return (
      <QueryClientProvider client={qc}>
        <AppDialogsProvider>
          <RouteProgress />
          <Outlet />
        </AppDialogsProvider>
      </QueryClientProvider>
    );
  }


  return (
    <QueryClientProvider client={qc}>
      <AppDialogsProvider>
      <RouteProgress />
      <a href="#conteudo" className="skip-link">Pular para o conteúdo</a>
      <div className="min-h-screen app-canvas">
        {/* desktop sidebar */}
        <div className="hidden md:block">
          <Sidebar collapsed={collapsed} onToggle={toggleCollapsed} />
        </div>
        {/* mobile drawer */}
        {mobileOpen && (
          <>
            <div className="fixed inset-0 z-30 bg-[color:var(--modal-backdrop)] animate-fade-in-soft md:hidden" onClick={() => setMobileOpen(false)} />
            <div className="md:hidden">
              <Sidebar collapsed={false} onToggle={() => setMobileOpen(false)} />
            </div>
          </>
        )}
        <div className={`transition-[padding] duration-300 ease-out ${collapsed ? "md:pl-[76px]" : "md:pl-[256px]"}`}>
          <TopBar onToggleSidebar={() => setMobileOpen(true)} />
          <main id="conteudo" tabIndex={-1} key={`${pathname}${privacy ? "#p" : ""}`} className="route-transition outline-none">
            <Outlet />
          </main>
        </div>
      </div>
      {askStage && (
        <StartupStagePrompt
          onDecide={(go, remember) => {
            setAskStage(false);
            if (remember) settings.set("startupStage", go ? "always" : "never");
            if (go) router.navigate({ to: "/apresentar" });
          }}
        />
      )}
      </AppDialogsProvider>

    </QueryClientProvider>
  );
}

function StartupStagePrompt({ onDecide }: { onDecide: (go: boolean, remember: boolean) => void }) {
  const [remember, setRemember] = useState(false);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onDecide(false, false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onDecide]);

  return (
    <div
      className="fixed inset-0 z-[70] grid place-items-center bg-[color:var(--modal-backdrop)] p-4 animate-fade-in-soft"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mv3-startup-title"
      onClick={() => onDecide(false, false)}
    >
      <div className="glass-card relative w-full max-w-[440px] p-6" onClick={(e) => e.stopPropagation()}>
        <button
          onClick={() => onDecide(false, false)}
          aria-label="Fechar"
          className="absolute right-3 top-3 grid size-8 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:text-[color:var(--text-main)]"
        >
          ✕
        </button>
        <span className="grid size-11 place-items-center rounded-xl border border-[color:var(--border-glass)] bg-[color:var(--gold-accent)]/12 text-[color:var(--gold-accent)]">
          <Presentation className="size-5" />
        </span>
        <h2 id="mv3-startup-title" className="mt-4 font-display text-lg uppercase leading-tight">Abrir no Modo Palco?</h2>
        <p className="mt-2 text-sm text-[color:var(--slate-light)]">
          Você tem reunião agora? Podemos abrir direto no ambiente de apresentação, sem expor valores nem outros clientes.
        </p>
        <label className="mt-4 flex items-center gap-2 text-xs text-[color:var(--slate-light)]">
          <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} className="accent-[color:var(--gold-accent)]" />
          Lembrar minha escolha (pode mudar em Configurações)
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button className="btn-ghost" onClick={() => onDecide(false, remember)}>Continuar no sistema</button>
          <button className="btn-gold inline-flex items-center gap-2" onClick={() => onDecide(true, remember)}>
            <Presentation className="size-4" /> Ir ao Modo Palco
          </button>
        </div>
      </div>
    </div>
  );
}
