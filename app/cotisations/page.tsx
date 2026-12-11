"use client";

import { CalendarDays, ChevronLeft, ChevronRight, CircleDollarSign, Clock3, Plus, Trash2 } from "lucide-react";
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
import {
  contributionStatut,
  contributionStatutLabels,
  contributionTone,
  isContributionPaid,
} from "@/lib/contributions";
import { useContributions, useMembers } from "@/lib/db/hooks";
import type { Contribution, ContributionStatut, DbParams } from "@/lib/types";
import {
  cn,
  createId,
  currentPeriod,
  formatDate,
  formatMoney,
  formatPeriod,
  fullName,
  lastDayOfMonth,
  shiftPeriod,
  toISODate,
} from "@/lib/utils";

type CreateForm = { montant: string; date_limite: string; note: string };
type StatusFilter = "tous" | ContributionStatut;
type DeleteTarget =
  | { kind: "row"; contribution: Contribution }
  | { kind: "group"; groupe_id: string; label: string };
type Group = {
  id: string;
  montant: number;
  date_limite: string;
  created_at: string;
  count: number;
  paid: number;
};

function emptyCreateForm(period: string): CreateForm {
  return { montant: "", date_limite: lastDayOfMonth(period), note: "" };
}

function sum(rows: Contribution[]): number {
  return rows.reduce((total, item) => total + item.montant, 0);
}

function futureUnpaidContributions(
  contributions: Contribution[],
  memberId: string,
  periode: string,
): Contribution[] {
  return contributions
    .filter((item) => item.member_id === memberId && item.periode > periode && !isContributionPaid(item))
    .sort((a, b) => a.periode.localeCompare(b.periode));
}

function allocateSurplus(
  rows: Contribution[],
  surplus: number,
): { covered: Contribution[]; remaining: number } {
  let remaining = surplus;
  const covered: Contribution[] = [];
  for (const row of rows) {
    if (remaining + 1e-9 >= row.montant) {
      covered.push(row);
      remaining -= row.montant;
    } else {
      break;
    }
  }
  return { covered, remaining };
}

export default function ContributionsPage() {
  const { runBatch } = useDatabase();
  const members = useMembers(true);
  const allContributions = useContributions();
  const [period, setPeriod] = useState(currentPeriod);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("tous");
  const [modalOpen, setModalOpen] = useState(false);
  const [createForm, setCreateForm] = useState<CreateForm>(() => emptyCreateForm(currentPeriod()));
  const [formError, setFormError] = useState("");
  const [paymentTarget, setPaymentTarget] = useState<Contribution | null>(null);
  const [paymentDate, setPaymentDate] = useState(toISODate);
  const [paymentAmount, setPaymentAmount] = useState("");
  const [paymentError, setPaymentError] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);

  const periodContributions = useMemo(
    () => allContributions.filter((item) => item.periode === period),
    [allContributions, period],
  );
  const groups = useMemo(() => {
    const byGroup = new Map<string, Group>();
    for (const item of periodContributions) {
      if (!item.groupe_id) continue;
      const id = item.groupe_id;
      const group =
        byGroup.get(id) ??
        {
          id,
          montant: item.montant,
          date_limite: item.date_limite,
          created_at: item.created_at,
          count: 0,
          paid: 0,
        };
      group.count += 1;
      if (isContributionPaid(item)) group.paid += 1;
      byGroup.set(id, group);
    }
    return Array.from(byGroup.values()).sort((a, b) => b.created_at.localeCompare(a.created_at));
  }, [periodContributions]);
  const filtered = periodContributions.filter(
    (item) => statusFilter === "tous" || contributionStatut(item) === statusFilter,
  );
  const paidRows = periodContributions.filter(isContributionPaid);
  const pendingRows = periodContributions.filter((item) => contributionStatut(item) === "en_attente");
  const lateRows = periodContributions.filter((item) => contributionStatut(item) === "en_retard");

  const paymentSurplus = paymentTarget ? Number(paymentAmount) - paymentTarget.montant : 0;
  const paymentPreview =
    paymentTarget && Number.isFinite(paymentSurplus) && paymentSurplus > 0
      ? allocateSurplus(
          futureUnpaidContributions(allContributions, paymentTarget.member_id, paymentTarget.periode),
          paymentSurplus,
        )
      : { covered: [] as Contribution[], remaining: 0 };

  const openCreate = () => {
    setCreateForm(emptyCreateForm(period));
    setFormError("");
    setModalOpen(true);
  };

  const saveContribution = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(createForm.montant);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Le montant doit être supérieur à zéro.");
      return;
    }
    if (!createForm.date_limite) {
      setFormError("Renseignez la date limite.");
      return;
    }
    if (members.length === 0) {
      setFormError("Ajoutez au moins un membre actif.");
      return;
    }
    const periode = createForm.date_limite.slice(0, 7);
    if (allContributions.some((item) => item.periode === periode && item.date_limite === createForm.date_limite)) {
      setFormError("Une cotisation avec cette date limite existe déjà pour cette période.");
      return;
    }

    const groupeId = createId();
    const createdAt = toISODate();
    const statements: { sql: string; params: DbParams }[] = [];
    for (const member of members) {
      const usesAdvance = Number(member.avance ?? 0) + 1e-9 >= amount;
      const statut = usesAdvance ? (createdAt > createForm.date_limite ? "en_retard" : "payee") : "en_attente";
      statements.push({
        sql: `INSERT INTO contributions (id, member_id, groupe_id, montant, date_cotisation, date_limite, periode, statut, note, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          createId(),
          member.id,
          groupeId,
          amount,
          usesAdvance ? createdAt : "",
          createForm.date_limite,
          periode,
          statut,
          createForm.note.trim(),
          createdAt,
        ] as DbParams,
      });
      if (usesAdvance) {
        statements.push({
          sql: "UPDATE members SET avance = MAX(0, avance - ?) WHERE id = ?",
          params: [amount, member.id] as DbParams,
        });
      }
    }
    runBatch(statements);
    setPeriod(periode);
    setModalOpen(false);
  };

  const openPayment = (item: Contribution) => {
    setPaymentTarget(item);
    setPaymentDate(toISODate());
    setPaymentAmount(String(item.montant));
    setPaymentError("");
  };

  const savePayment = (event: FormEvent) => {
    event.preventDefault();
    if (!paymentTarget) return;
    const current = allContributions.find((item) => item.id === paymentTarget.id);
    if (!current || current.date_cotisation) {
      setPaymentError("Cette cotisation a déjà été réglée.");
      return;
    }
    const amount = Number(paymentAmount);
    if (!Number.isFinite(amount) || amount < current.montant) {
      setPaymentError("Le montant reçu doit être au moins égal au montant de la cotisation.");
      return;
    }
    const date = paymentDate || toISODate();
    const statut = date > current.date_limite ? "en_retard" : "payee";
    const surplus = Math.max(0, amount - current.montant);
    const { covered, remaining } = allocateSurplus(
      futureUnpaidContributions(allContributions, current.member_id, current.periode),
      surplus,
    );
    const memberLabel = fullName({ nom: current.member_nom ?? "", prenoms: current.member_prenoms });
    const extras = [
      covered.length > 0 ? `+ ${covered.length} mois suivant(s)` : "",
      remaining > 0 ? `avance ${formatMoney(remaining)}` : "",
    ].filter(Boolean);
    const statements: { sql: string; params: DbParams }[] = [
      {
        sql: "UPDATE contributions SET date_cotisation = ?, statut = ? WHERE id = ?",
        params: [date, statut, current.id] as DbParams,
      },
      {
        sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
              VALUES (?, 'entree', 'cotisation', ?, ?, ?, ?, ?, ?)`,
        params: [
          createId(),
          amount,
          date,
          `Cotisation ${formatPeriod(current.periode)} — ${memberLabel}${extras.length > 0 ? ` (${extras.join(", ")})` : ""}`,
          current.member_id,
          current.id,
          toISODate(),
        ] as DbParams,
      },
    ];
    for (const row of covered) {
      const rowStatut = date > row.date_limite ? "en_retard" : "payee";
      statements.push({
        sql: "UPDATE contributions SET date_cotisation = ?, statut = ? WHERE id = ?",
        params: [date, rowStatut, row.id] as DbParams,
      });
    }
    if (remaining > 0) {
      statements.push({
        sql: "UPDATE members SET avance = avance + ? WHERE id = ?",
        params: [remaining, current.member_id] as DbParams,
      });
    }
    runBatch(statements);
    setPaymentTarget(null);
  };

  const confirmDelete = () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === "row") {
      runBatch([
        { sql: "DELETE FROM transactions WHERE reference_id = ?", params: [deleteTarget.contribution.id] },
        { sql: "DELETE FROM contributions WHERE id = ?", params: [deleteTarget.contribution.id] },
      ]);
    } else {
      runBatch([
        {
          sql: "DELETE FROM transactions WHERE reference_id IN (SELECT id FROM contributions WHERE groupe_id = ?)",
          params: [deleteTarget.groupe_id],
        },
        { sql: "DELETE FROM contributions WHERE groupe_id = ?", params: [deleteTarget.groupe_id] },
      ]);
    }
    setDeleteTarget(null);
  };

  return (
    <>
      <PageHeader
        title="Cotisations mensuelles"
        description="Création de la cotisation, paiement des membres et suivi des échéances"
        action={
          <Button onClick={openCreate} disabled={members.length === 0}>
            <Plus className="h-4 w-4" />
            Créer une cotisation
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard
          label="Encaissé"
          value={formatMoney(sum(paidRows))}
          hint={`${paidRows.length} paiement(s) enregistré(s)`}
          icon={CircleDollarSign}
          tone="success"
        />
        <StatCard
          label="En attente"
          value={String(pendingRows.length)}
          hint={formatMoney(sum(pendingRows))}
          icon={CalendarDays}
          tone="info"
        />
        <StatCard
          label="En retard"
          value={String(lateRows.length)}
          hint={formatMoney(sum(lateRows))}
          icon={Clock3}
          tone="warning"
        />
      </div>

      {groups.length > 0 ? (
        <div className="mt-6 space-y-2">
          <p className="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
            Cotisations créées pour {formatPeriod(period)}
          </p>
          {groups.map((group) => (
            <div
              key={group.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card px-4 py-3 text-sm shadow-sm"
            >
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <span className="font-semibold">{formatMoney(group.montant)}</span>
                <span className="text-muted-foreground">
                  Échéance : <span className="font-medium text-foreground">{formatDate(group.date_limite)}</span>
                </span>
                <span className="text-muted-foreground">
                  {group.count} membre(s) · {group.paid} payé(s)
                </span>
                <span className="text-muted-foreground">Créée le {formatDate(group.created_at)}</span>
              </div>
              <Button
                variant="ghost"
                size="sm"
                className="text-destructive hover:text-destructive"
                onClick={() =>
                  setDeleteTarget({
                    kind: "group",
                    groupe_id: group.id,
                    label: `${formatMoney(group.montant)} — échéance ${formatDate(group.date_limite)}`,
                  })
                }
              >
                <Trash2 className="h-4 w-4" />
                Supprimer
              </Button>
            </div>
          ))}
        </div>
      ) : null}

      <div className="mt-6 mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 rounded-xl border border-border bg-card p-1 shadow-sm">
          <Button variant="ghost" size="icon" onClick={() => setPeriod(shiftPeriod(period, -1))} aria-label="Mois précédent">
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-36 text-center text-sm font-semibold capitalize">{formatPeriod(period)}</span>
          <Button variant="ghost" size="icon" onClick={() => setPeriod(shiftPeriod(period, 1))} aria-label="Mois suivant">
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        <Select
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as StatusFilter)}
          className="w-auto min-w-40"
          aria-label="Filtrer par statut"
        >
          <option value="tous">Tous les statuts</option>
          <option value="en_attente">En attente</option>
          <option value="payee">Payées</option>
          <option value="en_retard">En retard</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CircleDollarSign}
          title="Aucune cotisation pour cette période"
          description="Créez la cotisation pour tous les membres actifs, puis enregistrez les paiements."
          actionLabel={members.length > 0 ? "Créer une cotisation" : undefined}
          onAction={members.length > 0 ? openCreate : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-3">Membre</th>
                <th className="px-5 py-3">Montant</th>
                <th className="px-5 py-3">Date de paiement</th>
                <th className="px-5 py-3">Date limite</th>
                <th className="px-5 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((item) => {
                const statut = contributionStatut(item);
                return (
                  <tr key={item.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-5 py-3 font-semibold">
                      {fullName({ nom: item.member_nom ?? "", prenoms: item.member_prenoms })}
                    </td>
                    <td className="px-5 py-3 font-semibold tabular-nums">{formatMoney(item.montant)}</td>
                    <td className="px-5 py-3 text-muted-foreground">{formatDate(item.date_cotisation)}</td>
                    <td className="px-5 py-3 text-muted-foreground">{formatDate(item.date_limite)}</td>
                    <td className="px-5 py-3">
                      <Badge tone={contributionTone(statut)}>{contributionStatutLabels[statut]}</Badge>
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-1">
                        {!isContributionPaid(item) ? (
                          <Button variant="outline" size="sm" onClick={() => openPayment(item)}>
                            <CircleDollarSign className="h-4 w-4" />
                            Payer
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget({ kind: "row", contribution: item })}
                          aria-label="Supprimer la cotisation du membre"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Créer une cotisation"
        description={`Une cotisation sera créée pour les ${members.length} membre(s) actif(s).`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="contribution-form">Créer la cotisation</Button>
          </>
        }
      >
        <form id="contribution-form" onSubmit={saveContribution} className="grid gap-4 sm:grid-cols-2">
          <Field label="Montant" required hint="Le même montant sera demandé à tous les membres actifs.">
            <Input
              type="number"
              min="1"
              step="1"
              value={createForm.montant}
              onChange={(event) => setCreateForm({ ...createForm, montant: event.target.value })}
              required
            />
          </Field>
          <Field label="Date limite" required hint="Le retard est calculé à partir de cette date.">
            <Input
              type="date"
              value={createForm.date_limite}
              onChange={(event) => setCreateForm({ ...createForm, date_limite: event.target.value })}
              required
            />
          </Field>
          <Field label="Note (facultatif)" className="sm:col-span-2">
            <Textarea
              value={createForm.note}
              onChange={(event) => setCreateForm({ ...createForm, note: event.target.value })}
              rows={2}
            />
          </Field>
          <p className="sm:col-span-2 rounded-xl bg-primary/10 px-3 py-2 text-sm text-primary">
            Période : {formatPeriod(createForm.date_limite.slice(0, 7) || period)}. Les cotisations seront créées en
            attente de paiement.
          </p>
          {formError ? (
            <p className="sm:col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p>
          ) : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(paymentTarget)}
        onClose={() => setPaymentTarget(null)}
        title="Enregistrer le paiement"
        description={
          paymentTarget
            ? `${fullName({ nom: paymentTarget.member_nom ?? "", prenoms: paymentTarget.member_prenoms })} · ${formatMoney(paymentTarget.montant)} · échéance ${formatDate(paymentTarget.date_limite)}`
            : ""
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setPaymentTarget(null)}>Annuler</Button>
            <Button type="submit" form="payment-form">Enregistrer le paiement</Button>
          </>
        }
      >
        <form id="payment-form" onSubmit={savePayment} className="grid gap-4">
          <Field
            label="Montant reçu"
            required
            hint="Saisissez un montant supérieur à la cotisation pour régler automatiquement les mois suivants."
          >
            <Input
              type="number"
              min={paymentTarget?.montant ?? 1}
              step="1"
              value={paymentAmount}
              onChange={(event) => setPaymentAmount(event.target.value)}
              required
            />
          </Field>
          <Field label="Date du paiement" required hint="Le statut est déterminé par rapport à l'échéance de la cotisation créée.">
            <Input
              type="date"
              value={paymentDate}
              onChange={(event) => setPaymentDate(event.target.value)}
              required
            />
          </Field>
          {paymentTarget && paymentDate ? (
            <p
              className={cn(
                "rounded-xl px-3 py-2 text-sm",
                paymentDate > paymentTarget.date_limite
                  ? "bg-warning/10 text-warning"
                  : "bg-success/10 text-success",
              )}
            >
              {paymentDate > paymentTarget.date_limite
                ? "Ce paiement sera enregistré comme en retard."
                : "Ce paiement sera enregistré comme payé dans les délais."}
            </p>
          ) : null}
          {paymentTarget && Number.isFinite(paymentSurplus) && paymentSurplus > 0 ? (
            <div className="rounded-xl bg-primary/10 px-3 py-2 text-sm text-primary">
              <p className="font-semibold">Surplus : {formatMoney(paymentSurplus)}</p>
              {paymentPreview.covered.length > 0 ? (
                <p>
                  Mois suivants réglés :{" "}
                  {paymentPreview.covered.map((row) => formatPeriod(row.periode)).join(", ")}
                </p>
              ) : null}
              {paymentPreview.remaining > 0 ? (
                <p>Reste conservé comme avance pour les prochains mois : {formatMoney(paymentPreview.remaining)}</p>
              ) : null}
            </div>
          ) : null}
          {paymentError ? (
            <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{paymentError}</p>
          ) : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={deleteTarget?.kind === "group" ? "Supprimer cette cotisation ?" : "Supprimer ce paiement ?"}
        message={
          deleteTarget?.kind === "group"
            ? `La cotisation ${deleteTarget.label} et tous les paiements associés seront supprimés.`
            : "La cotisation du membre et le mouvement de caisse correspondant, s'il existe, seront supprimés."
        }
        confirmLabel="Supprimer"
        onCancel={() => setDeleteTarget(null)}
        onConfirm={confirmDelete}
      />
    </>
  );
}
