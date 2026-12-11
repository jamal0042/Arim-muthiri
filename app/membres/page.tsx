"use client";

import { MapPin, Pencil, Phone, Search, Trash2, UserPlus, UsersRound, Wallet } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useDatabase } from "@/components/providers/database-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Textarea } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useAids, useContributions, useMembers } from "@/lib/db/hooks";
import { aideStatut, aideStatutLabels, aideTone } from "@/lib/aids";
import { contributionStatut, contributionStatutLabels, contributionTone } from "@/lib/contributions";
import type { AideType, Member } from "@/lib/types";
import {
  createId,
  formatCongolesePhone,
  formatDate,
  formatMoney,
  fullName,
  initials,
  toISODate,
} from "@/lib/utils";

const aideTypeLabels: Record<AideType, string> = { dote: "Dot", mariage: "Mariage", deuil: "Deuil" };

type FormState = {
  nom: string;
  prenoms: string;
  adresse: string;
  telephone: string;
  montant_adhesion: string;
  date_adhesion: string;
};

function emptyForm(): FormState {
  return {
    nom: "",
    prenoms: "",
    adresse: "",
    telephone: "",
    montant_adhesion: "",
    date_adhesion: toISODate(),
  };
}

export default function MembersPage() {
  const members = useMembers();
  const contributions = useContributions();
  const aids = useAids();
  const { execute, runBatch } = useDatabase();
  const [search, setSearch] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Member | null>(null);
  const [detail, setDetail] = useState<Member | null>(null);
  const [toDelete, setToDelete] = useState<Member | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState("");

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return members;
    return members.filter((member) =>
      `${member.nom} ${member.prenoms} ${member.telephone} ${member.adresse}`.toLowerCase().includes(query),
    );
  }, [members, search]);

  const totalAdhesions = members.reduce((sum, member) => sum + member.montant_adhesion, 0);
  const totalAvances = members.reduce((sum, member) => sum + (member.avance ?? 0), 0);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm());
    setFormError("");
    setModalOpen(true);
  };

  const openEdit = (member: Member) => {
    setEditing(member);
    setForm({
      nom: member.nom,
      prenoms: member.prenoms,
      adresse: member.adresse,
      telephone: member.telephone,
      montant_adhesion: String(member.montant_adhesion),
      date_adhesion: member.date_adhesion,
    });
    setFormError("");
    setModalOpen(true);
  };

  const saveMember = (event: FormEvent) => {
    event.preventDefault();
    if (!form.nom.trim() || !form.prenoms.trim() || !form.adresse.trim() || !form.telephone.trim()) {
      setFormError("Renseignez les noms, l'adresse et le numéro de téléphone.");
      return;
    }
    const telephone = formatCongolesePhone(form.telephone);
    if (!telephone) {
      setFormError("Utilisez un numéro congolais valide, par exemple +243 81 234 56 78.");
      return;
    }
    const amount = Number(form.montant_adhesion);
    if (!Number.isFinite(amount) || amount < 0) {
      setFormError("Le montant d'adhésion doit être un nombre positif.");
      return;
    }

    const now = toISODate();
    if (editing) {
      const statements = [
        {
          sql: `UPDATE members SET nom = ?, prenoms = ?, adresse = ?, telephone = ?, montant_adhesion = ?, date_adhesion = ? WHERE id = ?`,
          params: [form.nom.trim(), form.prenoms.trim(), form.adresse.trim(), telephone, amount, form.date_adhesion, editing.id] as (string | number)[],
        },
      ];
      const difference = amount - editing.montant_adhesion;
      if (difference !== 0) {
        statements.push({
          sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
                VALUES (?, ?, 'adhesion', ?, ?, ?, ?, '', ?)`,
          params: [
            createId(),
            difference > 0 ? "entree" : "sortie",
            Math.abs(difference),
            now,
            `Ajustement adhésion — ${fullName({ nom: form.nom, prenoms: form.prenoms })}`,
            editing.id,
            now,
          ] as (string | number)[],
        });
      }
      runBatch(statements);
    } else {
      const id = createId();
      const statements = [
        {
          sql: `INSERT INTO members (id, nom, prenoms, adresse, telephone, montant_adhesion, date_adhesion, actif, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
          params: [id, form.nom.trim(), form.prenoms.trim(), form.adresse.trim(), telephone, amount, form.date_adhesion, now] as (string | number)[],
        },
      ];
      if (amount > 0) {
        statements.push({
          sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
                VALUES (?, 'entree', 'adhesion', ?, ?, ?, ?, '', ?)`,
          params: [
            createId(),
            amount,
            form.date_adhesion,
            `Adhésion — ${fullName({ nom: form.nom, prenoms: form.prenoms })}`,
            id,
            now,
          ] as (string | number)[],
        });
      }
      runBatch(statements);
    }
    setModalOpen(false);
  };

  const deleteMember = () => {
    if (!toDelete) return;
    runBatch([
      {
        sql: `DELETE FROM transactions WHERE member_id = ?
              OR reference_id IN (SELECT id FROM contributions WHERE member_id = ?)
              OR reference_id IN (SELECT id FROM aids WHERE member_id = ?)`,
        params: [toDelete.id, toDelete.id, toDelete.id],
      },
      { sql: "DELETE FROM members WHERE id = ?", params: [toDelete.id] },
    ]);
    setToDelete(null);
    setDetail(null);
  };

  const detailContributions = detail ? contributions.filter((item) => item.member_id === detail.id) : [];
  const detailAids = detail ? aids.filter((aid) => aid.member_id === detail.id) : [];

  return (
    <>
      <PageHeader
        title="Membres"
        description="Enregistrement et suivi des membres de la mutualité"
        action={
          <Button onClick={openCreate}>
            <UserPlus className="h-4 w-4" />
            Nouveau membre
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Membres enregistrés" value={String(members.length)} icon={UsersRound} />
        <StatCard
          label="Membres actifs"
          value={String(members.filter((member) => member.actif === 1).length)}
          icon={UsersRound}
          tone="success"
        />
        <StatCard label="Total des adhésions" value={formatMoney(totalAdhesions)} icon={UserPlus} tone="info" />
        <StatCard label="Avances détenues" value={formatMoney(totalAvances)} icon={Wallet} tone="info" />
      </div>

      <div className="mt-6">
        <div className="mb-4 flex items-center gap-2 rounded-xl border border-border bg-card px-3 shadow-sm">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Rechercher un membre, un téléphone…"
            className="border-0 bg-transparent shadow-none focus-visible:ring-0"
            aria-label="Rechercher un membre"
          />
        </div>

        {filtered.length === 0 ? (
          <EmptyState
            icon={UsersRound}
            title={members.length === 0 ? "Aucun membre enregistré" : "Aucun résultat"}
            description={
              members.length === 0
                ? "Enregistrez le premier membre pour commencer à gérer la mutualité."
                : "Essayez une autre recherche."
            }
            actionLabel={members.length === 0 ? "Ajouter un membre" : undefined}
            onAction={members.length === 0 ? openCreate : undefined}
          />
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
                <tr>
                  <th className="px-5 py-3">Membre</th>
                  <th className="px-5 py-3">Contact</th>
                  <th className="px-5 py-3">Adresse</th>
                  <th className="px-5 py-3">Adhésion</th>
                  <th className="px-5 py-3">Statut</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((member) => (
                  <tr key={member.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-5 py-3">
                      <button type="button" className="flex items-center gap-3 text-left" onClick={() => setDetail(member)}>
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                          {initials(member.nom, member.prenoms)}
                        </span>
                        <span>
                          <span className="block font-semibold">{fullName(member)}</span>
                          <span className="block text-xs text-muted-foreground">
                            Depuis le {formatDate(member.date_adhesion)}
                          </span>
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-3 text-muted-foreground">{member.telephone}</td>
                    <td className="px-5 py-3 text-muted-foreground">{member.adresse}</td>
                    <td className="px-5 py-3 font-semibold tabular-nums">{formatMoney(member.montant_adhesion)}</td>
                    <td className="px-5 py-3">
                      <Badge tone={member.actif === 1 ? "success" : "neutral"}>
                        {member.actif === 1 ? "Actif" : "Inactif"}
                      </Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        <Button variant="ghost" size="icon" onClick={() => setDetail(member)} aria-label="Voir le détail">
                          <UsersRound className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="icon" onClick={() => openEdit(member)} aria-label="Modifier">
                          <Pencil className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => {
                            execute("UPDATE members SET actif = CASE actif WHEN 1 THEN 0 ELSE 1 END WHERE id = ?", [member.id]);
                          }}
                          aria-label={member.actif === 1 ? "Désactiver" : "Activer"}
                        >
                          <Badge tone={member.actif === 1 ? "warning" : "success"}>
                            {member.actif === 1 ? "Suspendre" : "Activer"}
                          </Badge>
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setToDelete(member)}
                          aria-label="Supprimer"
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
        )}
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? "Modifier le membre" : "Enregistrer un membre"}
        description="Les champs marqués d'un astérisque sont obligatoires."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Annuler
            </Button>
            <Button type="submit" form="member-form">
              {editing ? "Enregistrer les modifications" : "Enregistrer le membre"}
            </Button>
          </>
        }
      >
        <form id="member-form" onSubmit={saveMember} className="grid gap-4 sm:grid-cols-2">
          <Field label="Nom" required>
            <Input value={form.nom} onChange={(event) => setForm({ ...form, nom: event.target.value })} required />
          </Field>
          <Field label="Prénoms" required>
            <Input value={form.prenoms} onChange={(event) => setForm({ ...form, prenoms: event.target.value })} required />
          </Field>
          <Field label="Adresse" required className="sm:col-span-2">
            <Textarea
              value={form.adresse}
              onChange={(event) => setForm({ ...form, adresse: event.target.value })}
              rows={2}
              required
            />
          </Field>
          <Field label="Numéro de téléphone" required hint="Utilisez l'indicatif du Congo : +243">
            <Input
              type="tel"
              value={form.telephone}
              onChange={(event) => setForm({ ...form, telephone: event.target.value })}
              placeholder="+243 81 234 56 78"
              required
            />
          </Field>
          <Field label="Montant d'adhésion" required hint="Une entrée de caisse est créée automatiquement.">
            <Input
              type="number"
              min="0"
              step="1"
              value={form.montant_adhesion}
              onChange={(event) => setForm({ ...form, montant_adhesion: event.target.value })}
              required
            />
          </Field>
          <Field label="Date d'adhésion" required>
            <Input
              type="date"
              value={form.date_adhesion}
              onChange={(event) => setForm({ ...form, date_adhesion: event.target.value })}
              required
            />
          </Field>
          {formError ? (
            <p className="sm:col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">
              {formError}
            </p>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(detail)}
        onClose={() => setDetail(null)}
        title={detail ? fullName(detail) : ""}
        description="Fiche du membre"
        footer={<Button variant="outline" onClick={() => setDetail(null)}>Fermer</Button>}
      >
        {detail ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="flex items-center gap-2 rounded-xl bg-muted p-3 text-sm">
                <Phone className="h-4 w-4 text-primary" />
                {detail.telephone}
              </div>
              <div className="flex items-center gap-2 rounded-xl bg-muted p-3 text-sm">
                <MapPin className="h-4 w-4 text-primary" />
                {detail.adresse}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 text-center sm:grid-cols-4">
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">Adhésion</p>
                <p className="mt-1 text-sm font-semibold">{formatMoney(detail.montant_adhesion)}</p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">Avance</p>
                <p className="mt-1 text-sm font-semibold">{formatMoney(detail.avance ?? 0)}</p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">Cotisations</p>
                <p className="mt-1 text-sm font-semibold">{detailContributions.length}</p>
              </div>
              <div className="rounded-xl border border-border p-3">
                <p className="text-xs text-muted-foreground">Aides</p>
                <p className="mt-1 text-sm font-semibold">{detailAids.length}</p>
              </div>
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground uppercase">Dernières cotisations</p>
              {detailContributions.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune cotisation enregistrée.</p>
              ) : (
                <ul className="space-y-2">
                  {detailContributions.slice(0, 4).map((item) => {
                    const statut = contributionStatut(item);
                    return (
                      <li key={item.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                        <span className="text-muted-foreground">
                          {item.date_cotisation
                            ? formatDate(item.date_cotisation)
                            : `Échéance ${formatDate(item.date_limite)}`}
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge tone={contributionTone(statut)}>{contributionStatutLabels[statut]}</Badge>
                          <span className="font-semibold tabular-nums">{formatMoney(item.montant)}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
            <div>
              <p className="mb-2 text-xs font-semibold text-muted-foreground uppercase">Dernières aides</p>
              {detailAids.length === 0 ? (
                <p className="text-sm text-muted-foreground">Aucune aide enregistrée.</p>
              ) : (
                <ul className="space-y-2">
                  {detailAids.slice(0, 4).map((aid) => {
                    const statut = aideStatut(aid);
                    return (
                      <li key={aid.id} className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-sm">
                        <span className="text-muted-foreground">
                          {aideTypeLabels[aid.type]} · échéance {formatDate(aid.date_limite)}
                        </span>
                        <div className="flex items-center gap-2">
                          <Badge tone={aideTone(statut)}>{aideStatutLabels[statut]}</Badge>
                          <span className="font-semibold tabular-nums">{formatMoney(aid.montant)}</span>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        ) : null}
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Supprimer ce membre ?"
        message={`La suppression de ${toDelete ? fullName(toDelete) : ""} retirera aussi ses cotisations, ses aides et les mouvements associés. Cette action est définitive.`}
        confirmLabel="Supprimer définitivement"
        onCancel={() => setToDelete(null)}
        onConfirm={deleteMember}
      />
    </>
  );
}
