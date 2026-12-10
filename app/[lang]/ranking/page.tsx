import type { Metadata } from "next";
import { RankingFrame } from "@/components/RankingFrame";

export const metadata: Metadata = {
  title: "Ranking",
  description: "Ranking ELO histórico de pilotos y autos de Fórmula 1 según el Modelo Telemetry One y el Modelo Histórico Telemetry One."
};

export default function RankingPage() {
  return <RankingFrame title="Ranking histórico de pilotos y autos · Modelos Telemetry One" source="/laboratorio-historico/index.html" />;
}
