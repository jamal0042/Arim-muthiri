"use client";

import { ArrowDownToLine, ArrowUpFromLine, Boxes, PackageOpen, Plus, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useDatabase } from "@/components/providers/database-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useAssetMovements, useAssets, useMembers } from "@/lib/db/hooks";
import type { Asset, AssetMovement } from "@/lib/types";
import { createId, formatDate, formatMoney, fullName, toISODate } from "@/lib/utils";

type AssetForm = {
  designation: string;
  categorie: string;
  quantite: string;
  valeur_unitaire: string;
  etat: string;
  date_acquisition: string;
  localisation: string;
};

type MovementForm = {
  asset_id: string;
  member_id: string;
  type: "sortie" | "retour";
  date_mouvement: string;
  date_retour_prevue: string;
  motif: string;
};

function emptyAssetForm(): AssetForm {
  return {
    designation: "",
    categorie: "équipement",
    quantite: "1",
    valeur_unitaire: "",
    etat: "bon",
    date_acquisition: toISODate(),
    localisation: "",
  };
}

function emptyMovementForm(assetId: string, memberId: string): MovementForm {
  return {
    asset_id: assetId,
    member_id: memberId,
    type: "sortie",
    date_mouvement: toISODate(),
    date_retour_prevue: "",
    motif: "",
  };
}

export default function BiensPage() {
  const { execute } = useDatabase();
  const assets = useAssets();
  const movements = useAssetMovements();
  const members = useMembers(true);
  const [tab, setTab] = useState<"inventaire" | "circulations">("inventaire");
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [assetForm, setAssetForm] = useState<AssetForm>(emptyAssetForm);
  const [movementForm, setMovementForm] = useState<MovementForm>(() => emptyMovementForm("", ""));
  const [formError, setFormError] = useState("");
  const [toDelete, setToDelete] = useState<{ kind: "asset" | "movement"; id: string; label: string } | null>(null);

  const totalQuantity = assets.reduce((sum, asset) => sum + asset.quantite, 0);
  const totalValue = assets.reduce((sum, asset) => sum + asset.quantite * asset.valeur_unitaire, 0);
  const inCirculation = assets.reduce((sum, asset) => sum + (asset.en_circulation ?? 0), 0);

  const saveAsset = (event: FormEvent) => {
    event.preventDefault();
    const quantity = Number(assetForm.quantite);
    const value = Number(assetForm.valeur_unitaire);
    if (!assetForm.designation.trim() || !Number.isInteger(quantity) || quantity < 1) {
      setFormError("Renseignez une désignation et une quantité entière supérieure à zéro.");
      return;
    }
    if (!Number.isFinite(value) || value < 0) {
      setFormError("La valeur unitaire doit être positive.");
      return;
    }
    execute(
      `INSERT INTO assets (id, designation, categorie, quantite, valeur_unitaire, etat, date_acquisition, localisation, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        createId(),
        assetForm.designation.trim(),
        assetForm.categorie,
        quantity,
        value,
        assetForm.etat,
        assetForm.date_acquisition,
        assetForm.localisation.trim(),
        toISODate(),
      ],
    );
    setAssetModalOpen(false);
  };

  const saveMovement = (event: FormEvent) => {
    event.preventDefault();
    if (!movementForm.asset_id || !movementForm.member_id || !movementForm.date_mouvement) {
      setFormError("Sélectionnez un bien, un membre et une date.");
      return;
    }
    execute(
      `INSERT INTO asset_movements (id, asset_id, member_id, type, date_mouvement, date_retour_prevue, motif, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        createId(),
        movementForm.asset_id,
        movementForm.member_id,
        movementForm.type,
        movementForm.date_mouvement,
        movementForm.date_retour_prevue,
        movementForm.motif.trim(),
        toISODate(),
      ],
    );
    setMovementModalOpen(false);
  };

  const confirmDelete = () => {
    if (!toDelete) return;
    const table = toDelete.kind === "asset" ? "assets" : "asset_movements";
    execute(`DELETE FROM ${table} WHERE id = ?`, [toDelete.id]);
    setToDelete(null);
  };

  return (
    <>
      <PageHeader
        title="Biens de la mutualité"
        description="Inventaire et circulation des biens prêtés aux membres"
        action={
          <>
            <Button
              variant="outline"
              onClick={() => {
                setMovementForm(emptyMovementForm(assets[0]?.id ?? "", members[0]?.id ?? ""));
                setFormError("");
                setMovementModalOpen(true);
              }}
              disabled={assets.length === 0 || members.length === 0}
            >
              <ArrowUpFromLine className="h-4 w-4" />
              Enregistrer un mouvement
            </Button>
            <Button
              onClick={() => {
                setAssetForm(emptyAssetForm());
                setFormError("");
                setAssetModalOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Ajouter un bien
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Biens enregistrés" value={String(totalQuantity)} hint={`${assets.length} articles distincts`} icon={Boxes} />
        <StatCard label="Valeur de l'inventaire" value={formatMoney(totalValue)} icon={PackageOpen} tone="info" />
        <StatCard label="En circulation" value={String(inCirculation)} icon={ArrowUpFromLine} tone="warning" />
      </div>

      <div className="mt-6 mb-4 flex gap-2">
        <Button variant={tab === "inventaire" ? "primary" : "outline"} size="sm" onClick={() => setTab("inventaire")}>
          Inventaire
        </Button>
        <Button variant={tab === "circulations" ? "primary" : "outline"} size="sm" onClick={() => setTab("circulations")}>
          Circulations ({movements.length})
        </Button>
      </div>

      {tab === "inventaire" ? (
        assets.length === 0 ? (
          <EmptyState
            icon={Boxes}
            title="Inventaire vide"
            description="Ajoutez les biens appartenant à la mutualité (tentes, chaises, ustensiles…)."
            actionLabel="Ajouter un bien"
            onAction={() => { setAssetForm(emptyAssetForm()); setAssetModalOpen(true); }}
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3">Désignation</th>
                  <th className="px-5 py-3">Catégorie</th>
                  <th className="px-5 py-3">Quantité</th>
                  <th className="px-5 py-3">Disponible</th>
                  <th className="px-5 py-3">Valeur unitaire</th>
                  <th className="px-5 py-3">État</th>
                  <th className="px-5 py-3">Localisation</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {assets.map((asset: Asset) => (
                  <tr key={asset.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-5 py-3 font-semibold">{asset.designation}</td>
                    <td className="px-5 py-3 capitalize text-muted-foreground">{asset.categorie}</td>
                    <td className="px-5 py-3 tabular-nums">{asset.quantite}</td>
                    <td className="px-5 py-3 tabular-nums">
                      <Badge tone={(asset.en_circulation ?? 0) > 0 ? "warning" : "success"}>
                        {Math.max(asset.quantite - (asset.en_circulation ?? 0), 0)}
                      </Badge>
                    </td>
                    <td className="px-5 py-3 tabular-nums">{formatMoney(asset.valeur_unitaire)}</td>
                    <td className="px-5 py-3 capitalize text-muted-foreground">{asset.etat}</td>
                    <td className="px-5 py-3 text-muted-foreground">{asset.localisation || "—"}</td>
                    <td className="px-5 py-3 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        onClick={() => setToDelete({ kind: "asset", id: asset.id, label: asset.designation })}
                        aria-label="Supprimer le bien"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : movements.length === 0 ? (
        <EmptyState
          icon={ArrowUpFromLine}
          title="Aucune circulation"
          description="Enregistrez un prêt ou un retour de bien pour suivre qui détient chaque article."
          actionLabel="Enregistrer un mouvement"
          onAction={() => { setMovementForm(emptyMovementForm(assets[0]?.id ?? "", members[0]?.id ?? "")); setMovementModalOpen(true); }}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Bien</th>
                <th className="px-5 py-3">Membre</th>
                <th className="px-5 py-3">Mouvement</th>
                <th className="px-5 py-3">Retour prévu</th>
                <th className="px-5 py-3">Motif</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {movements.map((movement: AssetMovement) => (
                <tr key={movement.id} className="transition-colors hover:bg-muted/40">
                  <td className="px-5 py-3 text-muted-foreground">{formatDate(movement.date_mouvement)}</td>
                  <td className="px-5 py-3 font-semibold">{movement.asset_designation}</td>
                  <td className="px-5 py-3 text-muted-foreground">
                    {movement.member_id ? fullName({ nom: movement.member_nom ?? "", prenoms: movement.member_prenoms }) : "—"}
                  </td>
                  <td className="px-5 py-3">
                    <Badge tone={movement.type === "sortie" ? "warning" : "success"}>
                      {movement.type === "sortie" ? <ArrowUpFromLine className="h-3 w-3" /> : <ArrowDownToLine className="h-3 w-3" />}
                      {movement.type === "sortie" ? "Sortie" : "Retour"}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-muted-foreground">{formatDate(movement.date_retour_prevue)}</td>
                  <td className="px-5 py-3 text-muted-foreground">{movement.motif || "—"}</td>
                  <td className="px-5 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setToDelete({ kind: "movement", id: movement.id, label: movement.asset_designation ?? "le mouvement" })}
                      aria-label="Supprimer le mouvement"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={assetModalOpen}
        onClose={() => setAssetModalOpen(false)}
        title="Ajouter un bien"
        footer={
          <>
            <Button variant="outline" onClick={() => setAssetModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="asset-form">Ajouter</Button>
          </>
        }
      >
        <form id="asset-form" onSubmit={saveAsset} className="grid gap-4 sm:grid-cols-2">
          <Field label="Désignation" required className="sm:col-span-2">
            <Input value={assetForm.designation} onChange={(event) => setAssetForm({ ...assetForm, designation: event.target.value })} required />
          </Field>
          <Field label="Catégorie">
            <Select value={assetForm.categorie} onChange={(event) => setAssetForm({ ...assetForm, categorie: event.target.value })}>
              <option value="équipement">Équipement</option>
              <option value="mobilier">Mobilier</option>
              <option value="cuisine">Cuisine</option>
              <option value="autre">Autre</option>
            </Select>
          </Field>
          <Field label="État">
            <Select value={assetForm.etat} onChange={(event) => setAssetForm({ ...assetForm, etat: event.target.value })}>
              <option value="bon">Bon</option>
              <option value="usé">Usé</option>
              <option value="endommagé">Endommagé</option>
            </Select>
          </Field>
          <Field label="Quantité" required>
            <Input type="number" min="1" step="1" value={assetForm.quantite} onChange={(event) => setAssetForm({ ...assetForm, quantite: event.target.value })} required />
          </Field>
          <Field label="Valeur unitaire">
            <Input type="number" min="0" step="1" value={assetForm.valeur_unitaire} onChange={(event) => setAssetForm({ ...assetForm, valeur_unitaire: event.target.value })} />
          </Field>
          <Field label="Date d'acquisition" className="sm:col-span-2">
            <Input type="date" value={assetForm.date_acquisition} onChange={(event) => setAssetForm({ ...assetForm, date_acquisition: event.target.value })} />
          </Field>
          <Field label="Localisation" className="sm:col-span-2">
            <Input value={assetForm.localisation} onChange={(event) => setAssetForm({ ...assetForm, localisation: event.target.value })} />
          </Field>
          {formError ? <p className="sm:col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p> : null}
        </form>
      </Modal>

      <Modal
        open={movementModalOpen}
        onClose={() => setMovementModalOpen(false)}
        title="Circulation d'un bien"
        description="Suivez les prêts et les retours"
        footer={
          <>
            <Button variant="outline" onClick={() => setMovementModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="movement-form">Enregistrer</Button>
          </>
        }
      >
        <form id="movement-form" onSubmit={saveMovement} className="grid gap-4 sm:grid-cols-2">
          <Field label="Bien" required className="sm:col-span-2">
            <Select value={movementForm.asset_id} onChange={(event) => setMovementForm({ ...movementForm, asset_id: event.target.value })} required>
              <option value="">Choisir un bien</option>
              {assets.map((asset) => (
                <option key={asset.id} value={asset.id}>{asset.designation}</option>
              ))}
            </Select>
          </Field>
          <Field label="Membre" required className="sm:col-span-2">
            <Select value={movementForm.member_id} onChange={(event) => setMovementForm({ ...movementForm, member_id: event.target.value })} required>
              <option value="">Choisir un membre</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>{fullName(member)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Mouvement" required>
            <Select
              value={movementForm.type}
              onChange={(event) => setMovementForm({ ...movementForm, type: event.target.value as MovementForm["type"] })}
            >
              <option value="sortie">Sortie / prêt</option>
              <option value="retour">Retour</option>
            </Select>
          </Field>
          <Field label="Date" required>
            <Input type="date" value={movementForm.date_mouvement} onChange={(event) => setMovementForm({ ...movementForm, date_mouvement: event.target.value })} required />
          </Field>
          <Field label="Date de retour prévue">
            <Input type="date" value={movementForm.date_retour_prevue} onChange={(event) => setMovementForm({ ...movementForm, date_retour_prevue: event.target.value })} />
          </Field>
          <Field label="Motif ou précisions" className="sm:col-span-2">
            <Textarea value={movementForm.motif} onChange={(event) => setMovementForm({ ...movementForm, motif: event.target.value })} rows={2} />
          </Field>
          {formError ? <p className="sm:col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p> : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title={toDelete?.kind === "asset" ? "Supprimer ce bien ?" : "Supprimer cette circulation ?"}
        message={`${toDelete?.label ?? ""} sera retiré de la base. Cette action est définitive.`}
        confirmLabel="Supprimer"
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
