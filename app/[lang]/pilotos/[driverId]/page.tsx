import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/SiteFooter";
import { SiteHeader } from "@/components/SiteHeader";
import { formatRaceDate } from "@/lib/format";
import { getDriverProfile } from "@/lib/f1-data";
import { getHistoryEntity } from "@/lib/history";
import { HistoryDossier } from "@/components/HistoryDossier";
import { DriverOverview } from "@/components/DriverOverview";
import { DriverModelStrip } from "@/components/models/DriverModelStrip";

// Rendered on first visit, then cached like a static page (one copy per language).
export function generateStaticParams() {
  return [];
}

type Props = { params: Promise<{ driverId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { driverId } = await params;
  const profile = await getDriverProfile(driverId);
  if (!profile) return { title: "Piloto" };
  const description = `Historia, estadísticas, evolución y análisis de rendimiento de ${profile.identity.name}.`;
  return {
    title: profile.identity.name,
    description,
    openGraph: { title: `${profile.identity.name} — Telemetry One`, description, images: [profile.identity.image ?? "/og.png"] },
    twitter: { card: "summary_large_image", title: profile.identity.name, description, images: [profile.identity.image ?? "/og.png"] }
  };
}

function numberOrNull(value: string | number | null | undefined) {
  const parsed = typeof value === "string" ? Number(value) : value;
  return typeof parsed === "number" && Number.isFinite(parsed) ? parsed : null;
}

export default async function DriverPage({ params }: Props) {
  const { driverId } = await params;
  const [profile, history] = await Promise.all([getDriverProfile(driverId), getHistoryEntity("drivers", driverId)]);
  if (!profile) notFound();
  const { telemetry } = profile;

  return (
    <main id="top" className="inner-page driver-page">
      <SiteHeader />
      <DriverOverview profile={profile} history={history} />

      <section className="driver-body">
        {telemetry?.model ? (
          <DriverModelStrip driverId={driverId} initial={{
            rank: telemetry.model.rank ?? null,
            careerRating: numberOrNull(telemetry.model.careerRating),
            peakRating: numberOrNull(telemetry.peak?.rating),
            sustainedPrime: numberOrNull(telemetry.model.sustainedPrime)
          }} />
        ) : null}
        {history ? <p className="driver-compare-link"><Link href={`/historia/comparar?a=${history.id}`} prefetch={false}>Comparar con otro piloto</Link></p> : null}

        {history ? <HistoryDossier entity={history} /> : null}

        {profile.seasonResults.length ? (
          <>
            <div className="detail-heading">
              <div><p className="eyebrow eyebrow-red">RESULTADOS</p><h2>ÚLTIMAS <em>CARRERAS</em></h2></div>
            </div>
            <div className="driver-race-list">
              {profile.seasonResults.map((race) => {
                const result = race.results.find((item) => item.driverId === driverId);
                if (!result) return null;
                return (
                  <Link href={`/carreras/${race.round}?piloto=${driverId}#vueltas`} key={race.round}>
                    <span>R{race.round.padStart(2, "0")}</span>
                    <div><strong>{race.name}</strong><small>{formatRaceDate(race.date)} · {result.team}</small></div>
                    <b>P{result.position}</b>
                    <code>{result.time}</code>
                    <em>VUELTAS →</em>
                  </Link>
                );
              })}
            </div>
          </>
        ) : null}
      </section>
      <SiteFooter />
    </main>
  );
}
