import { createFileRoute } from "@tanstack/react-router";
import { DashboardPage } from "./dashboard";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Dashboard — SaaS Método V3" },
      { name: "description", content: "Visão executiva em tempo real: MRR, receita pontual, conversão e atividades do pipeline comercial." },
    ],
  }),
  component: DashboardPage,
});
