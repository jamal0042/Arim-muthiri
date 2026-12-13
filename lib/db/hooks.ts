"use client";

import { useMemo } from "react";
import { useDbQuery } from "@/components/providers/database-provider";
import type { Aid, Asset, AssetMovement, AideType, Contribution, Member, Transaction } from "@/lib/types";

export function useMembers(onlyActive = false): Member[] {
  return useDbQuery<Member>(
    `SELECT m.* FROM members m
     ${onlyActive ? "WHERE m.actif = 1" : ""}
     ORDER BY m.nom COLLATE NOCASE, m.prenoms COLLATE NOCASE`,
  );
}

export function useContributions(period?: string): Contribution[] {
  return useDbQuery<Contribution>(
    `SELECT c.*, m.nom AS member_nom, m.prenoms AS member_prenoms
     FROM contributions c
     JOIN members m ON m.id = c.member_id
     ${period ? "WHERE c.periode = ?" : ""}
     ORDER BY c.date_cotisation DESC, c.created_at DESC`,
    period ? [period] : [],
  );
}

export function useTransactions(type?: "entree" | "sortie"): Transaction[] {
  return useDbQuery<Transaction>(
    `SELECT t.*, m.nom AS member_nom, m.prenoms AS member_prenoms
     FROM transactions t
     LEFT JOIN members m ON m.id = t.member_id
     ${type ? "WHERE t.type = ?" : ""}
     ORDER BY t.date_operation DESC, t.created_at DESC`,
    type ? [type] : [],
  );
}

export function useAssets(): Asset[] {
  return useDbQuery<Asset>(
    `SELECT a.*,
      MAX(0,
        (SELECT COUNT(*) FROM asset_movements s WHERE s.asset_id = a.id AND s.type = 'sortie') -
        (SELECT COUNT(*) FROM asset_movements r WHERE r.asset_id = a.id AND r.type = 'retour')
      ) AS en_circulation,
      MAX(0,
        (SELECT COUNT(*) FROM asset_movements s WHERE s.asset_id = a.id AND s.type = 'sortie') -
        (SELECT COUNT(*) FROM asset_movements r WHERE r.asset_id = a.id AND r.type = 'retour')
      ) AS emprunte,
      MAX(0, a.quantite -
        MAX(0,
          (SELECT COUNT(*) FROM asset_movements s WHERE s.asset_id = a.id AND s.type = 'sortie') -
          (SELECT COUNT(*) FROM asset_movements r WHERE r.asset_id = a.id AND r.type = 'retour')
        )
      ) AS disponible
     FROM assets a
     ORDER BY a.designation COLLATE NOCASE`,
  );
}

export function useAssetMovements(): AssetMovement[] {
  return useDbQuery<AssetMovement>(
    `SELECT am.*, a.designation AS asset_designation, m.nom AS member_nom, m.prenoms AS member_prenoms
     FROM asset_movements am
     JOIN assets a ON a.id = am.asset_id
     LEFT JOIN members m ON m.id = am.member_id
     ORDER BY am.date_mouvement DESC, am.created_at DESC`,
  );
}

export function useAids(type?: AideType): Aid[] {
  return useDbQuery<Aid>(
    `SELECT a.*, m.nom AS member_nom, m.prenoms AS member_prenoms
     FROM aids a
     JOIN members m ON m.id = a.member_id
     ${type ? "WHERE a.type = ?" : ""}
     ORDER BY a.date_aide DESC, a.created_at DESC`,
    type ? [type] : [],
  );
}

export function useSettings(): Record<string, string> {
  const rows = useDbQuery<{ key: string; value: string }>("SELECT key, value FROM settings");
  return useMemo(
    () => Object.fromEntries(rows.map((row) => [row.key, row.value])),
    [rows],
  );
}

export function useAccountBalance(): number {
  const rows = useDbQuery<{ solde: number }>(
    `SELECT COALESCE(SUM(CASE WHEN type = 'entree' THEN montant ELSE -montant END), 0) AS solde
     FROM transactions`,
  );
  return rows[0]?.solde ?? 0;
}
