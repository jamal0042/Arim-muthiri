import type { Contribution, ContributionStatut } from "@/lib/types";
import { toISODate } from "@/lib/utils";

export const contributionStatutLabels: Record<ContributionStatut, string> = {
  en_attente: "En attente",
  payee: "Payée",
  en_retard: "En retard",
};

export function isContributionPaid(contribution: Contribution): boolean {
  return Boolean(contribution.date_cotisation) && contribution.statut !== "en_attente";
}

export function contributionStatut(contribution: Contribution, today = toISODate()): ContributionStatut {
  if (!contribution.date_cotisation || contribution.statut === "en_attente") {
    return contribution.date_limite && contribution.date_limite < today ? "en_retard" : "en_attente";
  }
  return contribution.date_cotisation > contribution.date_limite ? "en_retard" : "payee";
}

export function contributionTone(statut: ContributionStatut): "success" | "warning" | "neutral" {
  if (statut === "payee") return "success";
  if (statut === "en_retard") return "warning";
  return "neutral";
}
