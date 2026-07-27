import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Cinema Livre — Filmes Grátis Online" },
      {
        name: "description",
        content: "Assista a filmes grátis online. Cinema Livre: o melhor do cinema gratuito em um só lugar.",
      },
      { property: "og:title", content: "Cinema Livre — Filmes Grátis Online" },
      {
        property: "og:description",
        content: "Assista a filmes grátis online. O melhor do cinema gratuito em um só lugar.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return (
    <main className="relative min-h-screen w-full overflow-hidden bg-[oklch(0.129_0.042_264.695)] text-white">
      {/* Background image */}
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{
          backgroundImage:
            "url(https://image.tmdb.org/t/p/original/8Y43POKjjKDGI9MH89NW0JAzzow.jpg)",
        }}
      />
      {/* Dark gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/60 to-transparent" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-black/40" />

      {/* Content section */}
      <section className="relative z-10 flex min-h-screen items-center px-6 sm:px-12 lg:px-24">
        <div className="max-w-2xl space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/20 px-4 py-1.5 text-sm font-semibold text-emerald-300 ring-1 ring-emerald-400/30">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-400" />
            Grátis para assistir
          </span>

          <h1 className="text-5xl font-bold leading-tight tracking-tight sm:text-6xl lg:text-7xl drop-shadow-lg">
            Vingadores: Ultimato
          </h1>

          <div className="flex flex-wrap items-center gap-3 text-sm text-white/80">
            <span className="rounded bg-white/15 px-2 py-1 font-medium">2019</span>
            <span className="rounded bg-white/15 px-2 py-1 font-medium">Ação · Aventura</span>
            <span className="rounded bg-white/15 px-2 py-1 font-medium">3h 2min</span>
            <span className="rounded bg-yellow-400/90 px-2 py-1 font-bold text-black">
              ⭐ 8.4
            </span>
          </div>

          <p className="max-w-xl text-lg leading-relaxed text-white/85">
            Após os eventos devastadores de "Guerra Infinita", o universo está em
            ruínas. Com a ajuda dos aliados restantes, os Vingadores se reúnem
            mais uma vez para reverter as ações de Thanos e restaurar o equilíbrio
            do universo.
          </p>

          <div className="flex flex-wrap gap-4 pt-2">
            <button className="inline-flex items-center gap-2 rounded-lg bg-white px-8 py-3 text-base font-bold text-black transition-transform hover:scale-105 active:scale-95">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                viewBox="0 0 24 24"
                fill="currentColor"
                className="h-6 w-6"
              >
                <path d="M8 5v14l11-7z" />
              </svg>
              Assistir Agora
            </button>
            <button className="inline-flex items-center gap-2 rounded-lg bg-white/15 px-8 py-3 text-base font-semibold text-white ring-1 ring-white/30 backdrop-blur transition-colors hover:bg-white/25">
              + Minha Lista
            </button>
          </div>
        </div>
      </section>
    </main>
  );
}
