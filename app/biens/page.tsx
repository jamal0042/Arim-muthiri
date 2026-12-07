"use client";

import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Boxes,
  CalendarClock,
  PackageOpen,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useDatabase } from "@/components/providers/database-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { availableCount, borrowedCount, isLoanOverdue, outstandingLoans } from "@/lib/assets";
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

function assetToForm(asset: Asset): AssetForm {
  return {
    designation: asset.designation,
    categorie: asset.categorie,
    quantite: String(asset.quantite),
    valeur_unitaire: String(asset.valeur_unitaire),
    etat: asset.etat,
    date_acquisition: asset.date_acquisition,
    localisation: asset.localisation,
  };
}

function emptyMovementForm(
  assetId: string,
  memberId: string,
  type: MovementForm["type"] = "sortie",
): MovementForm {
  return {
    asset_id: assetId,
    member_id: memberId,
    type,
    date_mouvement: toISODate(),
    date_retour_prevue: "",
    motif: "",
  };
}

export default function BiensPage() {
  const { execute } = useDatabase();
  const assets = useAssets();
  const movements = useAssetMovements();
  const members = useMembers();
  const [tab, setTab] = useState<"inventaire" | "prets" | "circulations">("inventaire");
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [movementModalOpen, setMovementModalOpen] = useState(false);
  const [editingAsset, setEditingAsset] = useState<Asset | null>(null);
  const [assetForm, setAssetForm] = useState<AssetForm>(emptyAssetForm);
  const [movementForm, setMovementForm] = useState<MovementForm>(() => emptyMovementForm("", ""));
  const [formError, setFormError] = useState("");
  const [toDelete, setToDelete] = useState<{ kind: "asset" | "movement"; id: string; label: string } | null>(null);

  const loans = useMemo(() => outstandingLoans(movements), [movements]);
  const totalQuantity = assets.reduce((sum, asset) => sum + asset.quantite, 0);
  const totalAvailable = assets.reduce((sum, asset) => sum + availableCount(asset), 0);
  const totalBorrowed = assets.reduce((sum, asset) => sum + borrowedCount(asset), 0);
  const totalValue = assets.reduce((sum, asset) => sum + asset.quantite * asset.valeur_unitaire, 0);
  const overdueLoans = loans.filter((loan) => isLoanOverdue(loan)).length;

  const openAssetForm = (asset?: Asset) => {
    setEditingAsset(asset ?? null);
    setAssetForm(asset ? assetToForm(asset) : emptyAssetForm());
    setFormError("");
    setAssetModalOpen(true);
  };

  const openMovementForm = (
    assetId?: string,
    memberId = members.find((member) => member.actif === 1)?.id ?? "",
    type: MovementForm["type"] = "sortie",
  ) => {
    const defaultAssetId =
      assetId ??
      (type === "retour"
        ? assets.find((asset) => borrowedCount(asset) > 0)?.id
        : assets.find((asset) => availableCount(asset) > 0)?.id) ??
      assets[0]?.id ??
      "";
    setMovementForm(emptyMovementForm(defaultAssetId, memberId, type));
    setFormError("");
    setMovementModalOpen(true);
  };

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
    const current = editingAsset ? assets.find((asset) => asset.id === editingAsset.id) ?? editingAsset : null;
    if (current && quantity < borrowedCount(current)) {
      setFormError(
        `La quantité ne peut pas être inférieure aux ${borrowedCount(current)} exemplaire(s) déjà emprunté(s).`,
      );
      return;
    }
    const values = [
      assetForm.designation.trim(),
      assetForm.categorie,
      quantity,
      value,
      assetForm.etat,
      assetForm.date_acquisition,
      assetForm.localisation.trim(),
    ];
    if (current) {
      execute(
        `UPDATE assets SET designation = ?, categorie = ?, quantite = ?, valeur_unitaire = ?, etat = ?,
          date_acquisition = ?, localisation = ? WHERE id = ?`,
        [...values, current.id],
      );
    } else {
      execute(
        `INSERT INTO assets (id, designation, categorie, quantite, valeur_unitaire, etat, date_acquisition, localisation, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [createId(), ...values, toISODate()],
      );
    }
    setAssetModalOpen(false);
  };

  const saveMovement = (event: FormEvent) => {
    event.preventDefault();
    if (!movementForm.asset_id || !movementForm.member_id || !movementForm.date_mouvement) {
      setFormError("Sélectionnez un bien, un membre et une date.");
      return;
    }
    const asset = assets.find((item) => item.id === movementForm.asset_id);
    if (!asset) {
      setFormError("Choisissez un bien valide.");
      return;
    }
    const borrowed = borrowedCount(asset);
    const available = availableCount(asset);
    if (movementForm.type === "sortie" && available < 1) {
      setFormError(
        `Plus aucun exemplaire disponible pour A� ${asset.designation} A� (${borrowed} empruntAc(s) sur ${asset.quantite}).`,
      );
      return;
    }
    if (movementForm.type === "sortie" && asset.etat !== "bon") {
      setFormError(`Ce bien ne peut pas être prêté car son état est "${asset.etat}".`);
      return;
    }
    if (movementForm.type === "retour" && borrowed < 1) {
      setFormError(`Aucun exemplaire de « ${asset.designation} » n'est actuellement emprunté.`);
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

  const selectedAsset = assets.find((asset) => asset.id === movementForm.asset_id);
  const movementAssets = assets.filter((asset) => {
    if (asset.id === movementForm.asset_id) return true;
    if (movementForm.type === "retour") return borrowedCount(asset) > 0;
    return availableCount(asset) > 0 && asset.etat === "bon";
  });
  const selectableMembers =
    movementForm.type === "retour" ? members : members.filter((member) => member.actif === 1);

  return (
    <>
      <PageHeader
        title="Biens de la mutualité"
        description="Inventaire, stock disponible et prêts aux membres"
        action={
          <>
            <Button variant="outline" onClick={() => openMovementForm()} disabled={assets.length === 0 || members.length === 0}>
              <ArrowUpFromLine className="h-4 w-4" />
              Enregistrer un mouvement
            </Button>
            <Button onClick={() => openAssetForm()}>
              <Plus className="h-4 w-4" />
              Ajouter un bien
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Biens enregistrés"
          value={String(totalQuantity)}
          hint={`${assets.length} article(s) distinct(s)`}
          icon={Boxes}
        />
        <StatCard
          label="Disponibles"
          value={String(totalAvailable)}
          hint={`sur ${totalQuantity} exemplaire(s)`}
          icon={PackageOpen}
          tone="success"
        />
        <StatCard
          label="Empruntés"
          value={String(totalBorrowed)}
          hint={`${loans.length} prêt(s) en cours${overdueLoans > 0 ? ` · ${overdueLoans} en retard` : ""}`}
          icon={ArrowUpFromLine}
          tone="warning"
        />
        <StatCard label="Valeur de l'inventaire" value={formatMoney(totalValue)} icon={PackageOpen} tone="info" />
      </div>

      <div className="mt-6 mb-4 flex gap-2">
        <Button variant={tab === "inventaire" ? "primary" : "outline"} size="sm" onClick={() => setTab("inventaire")}>
          Inventaire
        </Button>
        <Button variant={tab === "prets" ? "primary" : "outline"} size="sm" onClick={() => setTab("prets")}>
          Prêts en cours ({loans.length})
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
            onAction={() => openAssetForm()}
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3">Désignation</th>
                  <th className="px-5 py-3">Catégorie</th>
                  <th className="px-5 py-3">Quantité</th>
                  <th className="px-5 py-3">Emprunté</th>
                  <th className="px-5 py-3">Disponible</th>
                  <th className="px-5 py-3">Valeur unitaire</th>
                  <th className="px-5 py-3">État</th>
                  <th className="px-5 py-3">Localisation</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {assets.map((asset) => (
                  <tr key={asset.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-5 py-3 font-semibold">{asset.designation}</td>
                    <td className="px-5 py-3 capitalize text-muted-foreground">{asset.categorie}</td>
                    <td className="px-5 py-3 tabular-nums">{asset.quantite}</td>
                    <td className="px-5 py-3 tabular-nums">
                      <Badge tone={borrowedCount(asset) > 0 ? "warning" : "neutral"}>{borrowedCount(asset)}</Badge>
                    </td>
                    <td className="px-5 py-3 tabular-nums">
                      <Badge tone={availableCount(asset) > 0 ? "success" : "warning"}>{availableCount(asset)}</Badge>
                    </td>
                    <td className="px-5 py-3 tabular-nums">{formatMoney(asset.valeur_unitaire)}</td>
                    <td className="px-5 py-3 capitalize text-muted-foreground">{asset.etat}</td>
                    <td className="px-5 py-3 text-muted-foreground">{asset.localisation || "—"}</td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => openMovementForm(asset.id, "", "sortie")}
                          disabled={availableCount(asset) < 1 || asset.etat !== "bon"}
                          aria-label="PrA�ter un exemplaire"
                          title={asset.etat !== "bon" ? "Bien non disponible au prêt (état)" : "PrA�ter un exemplaire"}
                        >
                          <ArrowUpFromLine className="h-4 w-4" />
                        </Button>
                        {borrowedCount(asset) > 0 ? (
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => openMovementForm(asset.id, "", "retour")}
                            aria-label="Enregistrer un retour"
                            title="Enregistrer un retour"
                          >
                            <ArrowDownToLine className="h-4 w-4" />
                          </Button>
                        ) : null}
                        <Button variant="ghost" size="icon" onClick={() => openAssetForm(asset)} aria-label="Modifier le bien">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setToDelete({ kind: "asset", id: asset.id, label: asset.designation })}
                          aria-label="Supprimer le bien"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : tab === "prets" ? (
        loans.length === 0 ? (
          <EmptyState
            icon={ArrowUpFromLine}
            title="Aucun prêt en cours"
            description="Les biens prêtés non encore retournés apparaîtront ici, regroupés par membre."
            actionLabel="Enregistrer un prêt"
            onAction={() => openMovementForm()}
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3">Bien</th>
                  <th className="px-5 py-3">Membre</th>
                  <th className="px-5 py-3">Exemplaires</th>
                  <th className="px-5 py-3">Dernier prêt</th>
                  <th className="px-5 py-3">Retour prévu</th>
                  <th className="px-5 py-3">Statut</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {loans.map((loan) => {
                  const overdue = isLoanOverdue(loan);
                  return (
                    <tr key={loan.key} className="transition-colors hover:bg-muted/40">
                      <td className="px-5 py-3 font-semibold">{loan.assetName}</td>
                      <td className="px-5 py-3 text-muted-foreground">{loan.memberName}</td>
                      <td className="px-5 py-3 font-semibold tabular-nums">{loan.count}</td>
                      <td className="px-5 py-3 text-muted-foreground">{formatDate(loan.lastLoanDate)}</td>
                      <td className="px-5 py-3 text-muted-foreground">{formatDate(loan.expectedDate)}</td>
                      <td className="px-5 py-3">
                        <Badge tone={overdue ? "warning" : "info"}>
                          {overdue ? <CalendarClock className="h-3 w-3" /> : null}
                          {overdue ? "En retard" : "En cours"}
                        </Badge>
                      </td>
                      <td className="px-5 py-3 text-right">
                        <Button variant="outline" size="sm" onClick={() => openMovementForm(loan.assetId, loan.memberId, "retour")}>
                          <ArrowDownToLine className="h-4 w-4" />
                          Retour
                        </Button>
                      </td>
                    </tr>
                  );
                })}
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
          onAction={() => openMovementForm()}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[880px] text-left text-sm">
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
                    {movement.member_id
                      ? fullName({ nom: movement.member_nom ?? "", prenoms: movement.member_prenoms })
                      : "—"}
                  </td>
                  <td className="px-5 py-3">
                    <Badge tone={movement.type === "sortie" ? "warning" : "success"}>
                      {movement.type === "sortie" ? (
                        <ArrowUpFromLine className="h-3 w-3" />
                      ) : (
                        <ArrowDownToLine className="h-3 w-3" />
                      )}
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
        title={editingAsset ? "Modifier le bien" : "Ajouter un bien"}
        description={
          editingAsset
            ? `${borrowedCount(editingAsset)} exemplaire(s) actuellement emprunté(s).`
            : "Définissez le nombre d'exemplaires disponibles au départ."
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setAssetModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="asset-form">{editingAsset ? "Enregistrer" : "Ajouter"}</Button>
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
          <Field label="Quantité totale" required hint="Elle ne peut pas être inférieure au nombre d'exemplaires empruntés.">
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
        description="Un prêt est refusé si aucun exemplaire n'est disponible."
        footer={
          <>
            <Button variant="outline" onClick={() => setMovementModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="movement-form">Enregistrer</Button>
          </>
        }
      >
        <form id="movement-form" onSubmit={saveMovement} className="grid gap-4 sm:grid-cols-2">
          <Field
            label="Bien"
            required
            className="sm:col-span-2"
            hint={
              selectedAsset
                ? `État: ${selectedAsset.etat} · ${availableCount(selectedAsset)} disponible(s) · ${borrowedCount(selectedAsset)} emprunté(s) sur ${selectedAsset.quantite}`
                : undefined
            }
          >
            <Select value={movementForm.asset_id} onChange={(event) => setMovementForm({ ...movementForm, asset_id: event.target.value })} required>
              <option value="">
                {movementForm.type === "retour"
                  ? "Choisir un bien emprunté"
                  : "Choisir un bien disponible"}
              </option>
              {movementAssets.length === 0 ? (
                <option value="" disabled>
                  {movementForm.type === "retour"
                    ? "Aucun bien actuellement emprunté"
                    : "Aucun bien disponible"}
                </option>
              ) : null}
              {movementAssets.map((asset) => (
                <option key={asset.id} value={asset.id}>
                  {asset.designation} — {availableCount(asset)} dispo / {borrowedCount(asset)} emprunté(s) sur {asset.quantite}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Membre" required className="sm:col-span-2">
            <Select value={movementForm.member_id} onChange={(event) => setMovementForm({ ...movementForm, member_id: event.target.value })} required>
              <option value="">Choisir un membre</option>
              {selectableMembers.map((member) => (
                <option key={member.id} value={member.id}>{fullName(member)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Mouvement" required>
            <Select
              value={movementForm.type}
              onChange={(event) => {
                const nextType = event.target.value as MovementForm["type"];
                const currentAsset = assets.find((asset) => asset.id === movementForm.asset_id);
                const currentAssetValid =
                  currentAsset !== undefined &&
                  (nextType === "retour" ? borrowedCount(currentAsset) > 0 : availableCount(currentAsset) > 0);
                const fallbackAsset =
                  (currentAssetValid ? currentAsset : undefined) ??
                  assets.find((asset) => (nextType === "retour" ? borrowedCount(asset) > 0 : availableCount(asset) > 0));
                setMovementForm({
                  ...movementForm,
                  type: nextType,
                  asset_id: fallbackAsset?.id ?? "",
                });
              }}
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
        message={
          toDelete?.kind === "asset"
            ? `${toDelete.label} et tous ses mouvements seront retirés de la base. Cette action est définitive.`
            : `${toDelete?.label ?? ""} sera retiré de la base. Cette action est définitive.`
        }
        confirmLabel="Supprimer"
        onCancel={() => setToDelete(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
