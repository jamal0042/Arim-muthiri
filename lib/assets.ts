import type { Asset, AssetMovement } from "@/lib/types";
import { toISODate } from "@/lib/utils";

export type OutstandingLoan = {
  key: string;
  assetId: string;
  memberId: string;
  assetName: string;
  memberName: string;
  count: number;
  lastLoanDate: string;
  expectedDate: string;
};

export function borrowedCount(asset: Asset): number {
  return asset.emprunte ?? asset.en_circulation ?? 0;
}

export function availableCount(asset: Asset): number {
  return asset.disponible ?? Math.max(asset.quantite - borrowedCount(asset), 0);
}

export function outstandingLoans(movements: AssetMovement[]): OutstandingLoan[] {
  const byPair = new Map<string, OutstandingLoan>();
  for (const movement of [...movements].sort((a, b) => a.date_mouvement.localeCompare(b.date_mouvement))) {
    const key = `${movement.asset_id}|${movement.member_id}`;
    const loan =
      byPair.get(key) ??
      {
        key,
        assetId: movement.asset_id,
        memberId: movement.member_id,
        assetName: movement.asset_designation ?? "Bien",
        memberName:
          movement.member_id ? `${movement.member_prenoms ?? ""} ${movement.member_nom ?? ""}`.trim() : "—",
        count: 0,
        lastLoanDate: "",
        expectedDate: "",
      };
    if (movement.type === "sortie") {
      loan.count += 1;
      loan.lastLoanDate = movement.date_mouvement;
      if (movement.date_retour_prevue) loan.expectedDate = movement.date_retour_prevue;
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
