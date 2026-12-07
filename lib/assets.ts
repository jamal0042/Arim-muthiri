import type { Asset, AssetMovement } from "@/lib/types";
import { toISODate } from "@/lib/utils";

export type OutstandingLoan = {
  key: string;
  assetId: string;
  memberId: string;
  beneficiaire: string;
  assetName: string;
  memberName: string;
  count: number;
  lastLoanDate: string;
  expectedDate: string;
  montantLocation: number;
  exonere: boolean;
};

export function borrowedCount(asset: Asset): number {
  return asset.emprunte ?? asset.en_circulation ?? 0;
}

export function availableCount(asset: Asset): number {
  return asset.disponible ?? Math.max(asset.quantite - borrowedCount(asset), 0);
}

export function isExternalBorrower(movement: Pick<AssetMovement, "member_id">): boolean {
  return !movement.member_id;
}

function borrowerName(movement: AssetMovement): string {
  if (movement.member_id) {
    const name = `${movement.member_prenoms ?? ""} ${movement.member_nom ?? ""}`.trim();
    if (name) return name;
  }
  return movement.beneficiaire?.trim() || "—";
}

export function outstandingLoans(movements: AssetMovement[]): OutstandingLoan[] {
  const byPair = new Map<string, OutstandingLoan>();
  for (const movement of [...movements].sort((a, b) => a.date_mouvement.localeCompare(b.date_mouvement))) {
    const memberId = movement.member_id ?? "";
    const beneficiaire = movement.beneficiaire ?? "";
    const key = `${movement.asset_id}|${memberId || `ext:${beneficiaire}`}`;
    const loan =
      byPair.get(key) ??
      {
        key,
        assetId: movement.asset_id,
        memberId,
        beneficiaire,
        assetName: movement.asset_designation ?? "Bien",
        memberName: borrowerName(movement),
        count: 0,
        lastLoanDate: "",
        expectedDate: "",
        montantLocation: 0,
        exonere: false,
      };
    if (movement.type === "sortie") {
      loan.count += 1;
      loan.lastLoanDate = movement.date_mouvement;
      if (movement.date_retour_prevue) loan.expectedDate = movement.date_retour_prevue;
      loan.montantLocation = movement.montant_location ?? 0;
      loan.exonere = Boolean(movement.exonere);
      if (beneficiaire) loan.beneficiaire = beneficiaire;
      if (memberId) loan.memberId = memberId;
      loan.memberName = borrowerName(movement);
    } else {
      loan.count -= 1;
    }
    byPair.set(key, loan);
  }
  return Array.from(byPair.values())
    .filter((loan) => loan.count > 0)
    .sort((a, b) => a.expectedDate.localeCompare(b.expectedDate));
}

export function isLoanOverdue(loan: OutstandingLoan, today = toISODate()): boolean {
  return Boolean(loan.expectedDate) && loan.expectedDate < today;
}
