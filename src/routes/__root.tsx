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
import { useEffect, type ReactNode } from "react";
import {
  LayoutDashboard,
  Kanban,
  Palette,
  FileText,
  Users,
  Sun,
  Moon,
  Sparkles,
} from "lucide-react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { useThemeStore } from "../lib/stores/theme-store";
import { useOperatorStore } from "../lib/stores/operator-store";
import { ensureSeed } from "../lib/db";

const NO_FOUC = `(function(){try{var t=localStorage.getItem('mv3-theme')||'dark';if(t==='light')document.documentElement.classList.add('light-theme');}catch(e){}})();`;

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4">
      <div className="max-w-md text-center">
        <h1 className="font-display text-7xl font-bold text-[color:var(--gold-accent)]">404</h1>
        <h2 className="mt-4 text-xl font-semibold">Página não encontrada</h2>
        <p className="mt-2 text-sm text-[color:var(--slate-light)]">
          O recurso que você procura não existe ou foi movido.
        </p>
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
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);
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
      { property: "og:description", content: "Sistema Comercial PAI: pipeline, apresentador e propostas em um só lugar." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Sora:wght@500;600;700;800&display=swap" },
      { rel: "icon", href: "/favicon.ico", type: "image/x-icon" },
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
    <html lang="pt-BR">
      <head><HeadContent /></head>
      <body>{children}<Scripts /></body>
    </html>
  );
}

const NAV = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/progresso", label: "Funil", icon: Kanban },
  { to: "/templates", label: "Templates & Nichos", icon: Palette },
  { to: "/escopos", label: "Escopos V3", icon: FileText },
  { to: "/clientes", label: "Clientes", icon: Users },
] as const;

function Header() {
  const { theme, toggle, init } = useThemeStore();
  const initOp = useOperatorStore((s) => s.init);
  const operator = useOperatorStore((s) => s.operator);
  const operators = useOperatorStore((s) => s.operators);
  const setOperator = useOperatorStore((s) => s.setOperator);
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isPresenter = pathname.includes("/apresentar");

  useEffect(() => { init(); initOp(); ensureSeed(); }, [init, initOp]);

  if (isPresenter) return null;

  return (
    <header className="sticky top-0 z-40 border-b border-[color:var(--border-card)] bg-[color:var(--navy-surface)]/85 backdrop-blur-xl">
      <div className="mx-auto flex max-w-[1400px] items-center gap-4 px-4 py-3 md:px-6">
        <Link to="/dashboard" className="flex items-center gap-2 shrink-0">
          <div className="grid size-9 place-items-center rounded-lg bg-gradient-to-br from-[color:var(--gold-accent)] to-[color:var(--gold-accent-hover)] text-[#0b0f1a] shadow-[var(--shadow-gold)]">
            <Sparkles className="size-5" />
          </div>
          <div className="hidden sm:block">
            <div className="font-display text-sm font-bold leading-tight">SaaS Método V3</div>
            <div className="text-[10px] uppercase tracking-widest text-[color:var(--slate-light)]">Sistema Comercial PAI</div>
          </div>
        </Link>

        <nav className="ml-2 hidden flex-1 items-center gap-1 md:flex">
          {NAV.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="group flex items-center gap-2 rounded-md px-3 py-2 text-sm font-medium text-[color:var(--slate-light)] transition-colors hover:bg-[color:var(--navy-deep)] hover:text-[color:var(--text-main)] [&.active]:bg-[color:var(--navy-deep)] [&.active]:text-[color:var(--gold-accent)]"
              activeProps={{ className: "active" }}
            >
              <Icon className="size-4" />
              <span>{label}</span>
            </Link>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-2">
          <select
            value={operator}
            onChange={(e) => setOperator(e.target.value)}
            className="input-field !w-auto !py-1.5 text-xs"
            aria-label="Operador atual"
          >
            {operators.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
          <button
            onClick={toggle}
            className="btn-ghost !p-2"
            aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"}
            title="Alternar tema"
          >
            {theme === "dark" ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
      </div>

      <nav className="flex overflow-x-auto scrollbar-hidden border-t border-[color:var(--border-card)] px-2 py-1 md:hidden">
        {NAV.map(({ to, label, icon: Icon }) => (
          <Link
            key={to}
            to={to}
            className="flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs text-[color:var(--slate-light)] [&.active]:text-[color:var(--gold-accent)]"
            activeProps={{ className: "active" }}
          >
            <Icon className="size-3.5" /> {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}

const qc = new QueryClient();

function RootComponent() {
  return (
    <QueryClientProvider client={qc}>
      <Header />
      <Outlet />
    </QueryClientProvider>
  );
}
