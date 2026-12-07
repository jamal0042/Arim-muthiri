import type { Aid, AideStatut } from "@/lib/types";
import { toISODate } from "@/lib/utils";

export const aideStatutLabels: Record<AideStatut, string> = {
  en_cours: "En cours",
  verse: "Versée",
  en_retard: "En retard",
  cloture: "Clôturée",
};

export function isAidPaid(aid: Aid): boolean {
  if (aid.statut === "cloture") return false;
  if (aid.date_versement) return aid.statut !== "en_cours";
  return aid.statut === "verse";
}

export function aideDateVersement(aid: Aid): string {
  if (aid.date_versement) return aid.date_versement;
  return aid.statut === "verse" ? aid.date_aide : "";
}

export function aideStatut(aid: Aid, today = toISODate()): AideStatut {
  if (aid.statut === "cloture") return "cloture";
  const paidDate = aideDateVersement(aid);
  if (paidDate && aid.statut !== "en_cours") {
    return aid.date_limite && paidDate > aid.date_limite ? "en_retard" : "verse";
  }
  return aid.date_limite && aid.date_limite < today ? "en_retard" : "en_cours";
}

export function aideTone(statut: AideStatut): "success" | "warning" | "neutral" | "info" {
  if (statut === "verse") return "success";
  if (statut === "en_retard") return "warning";
  if (statut === "cloture") return "neutral";
  return "info";
}

export function aidExemptMemberIds(aids: Aid[]): Set<string> {
  const ids = new Set<string>();
  for (const aid of aids) {
    if (aid.statut !== "cloture") ids.add(aid.member_id);
  }
  return ids;
}
