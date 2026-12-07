import { redirect } from "next/navigation";
import { RECAP_SEASON } from "@/lib/season-recap";

/** /temporada/resumen always points at the latest closed season. */
export default function SeasonRecapIndex() {
  redirect(`/temporada/resumen/${RECAP_SEASON}`);
}
