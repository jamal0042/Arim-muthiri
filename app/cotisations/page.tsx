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
import { useContributions, useMembers } from "@/lib/db/hooks";
import type { Contribution } from "@/lib/types";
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

type FormState = {
  member_id: string;
  montant: string;
  date_cotisation: string;
  date_limite: string;
  note: string;
};

function emptyForm(period: string, memberId: string): FormState {
  return {
    member_id: memberId,
    montant: "",
    date_cotisation: toISODate().startsWith(period) ? toISODate() : lastDayOfMonth(period),
    date_limite: lastDayOfMonth(period),
    note: "",
  };
}

export default function ContributionsPage() {
  const { runBatch } = useDatabase();
  const members = useMembers(true);
  const allContributions = useContributions();
  const [period, setPeriod] = useState(currentPeriod);
  const [statusFilter, setStatusFilter] = useState<"tous" | "payee" | "en_retard">("tous");
  const [modalOpen, setModalOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Contribution | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyForm(currentPeriod(), ""));
  const [formError, setFormError] = useState("");

  const periodContributions = useMemo(
    () => allContributions.filter((item) => item.periode === period),
    [allContributions, period],
  );
  const filtered = periodContributions.filter(
    (item) => statusFilter === "tous" || item.statut === statusFilter,
  );
  const total = periodContributions.reduce((sum, item) => sum + item.montant, 0);
  const late = periodContributions.filter((item) => item.statut === "en_retard");

  const openCreate = () => {
    setForm(emptyForm(period, members[0]?.id ?? ""));
    setFormError("");
    setModalOpen(true);
  };

  const saveContribution = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(form.montant);
    if (!form.member_id) {
      setFormError("Sélectionnez un membre.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Le montant doit être supérieur à zéro.");
      return;
    }
    if (!form.date_cotisation || !form.date_limite) {
      setFormError("Renseignez la date de cotisation et la date limite.");
      return;
    }

    const id = createId();
    const statut = form.date_cotisation > form.date_limite ? "en_retard" : "payee";
    const member = members.find((item) => item.id === form.member_id);
    runBatch([
      {
        sql: `INSERT INTO contributions (id, member_id, montant, date_cotisation, date_limite, periode, statut, note, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [
          id,
          form.member_id,
          amount,
          form.date_cotisation,
          form.date_limite,
          form.date_cotisation.slice(0, 7),
          statut,
          form.note.trim(),
          toISODate(),
        ],
      },
      {
        sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
              VALUES (?, 'entree', 'cotisation', ?, ?, ?, ?, ?, ?)`,
        params: [
          createId(),
          amount,
          form.date_cotisation,
          `Cotisation ${formatPeriod(form.date_cotisation.slice(0, 7))} — ${member ? fullName(member) : "Membre"}`,
          form.member_id,
          id,
          toISODate(),
        ],
      },
    ]);
    setModalOpen(false);
  };

  const deleteContribution = () => {
    if (!toDelete) return;
    runBatch([
      { sql: "DELETE FROM transactions WHERE reference_id = ?", params: [toDelete.id] },
      { sql: "DELETE FROM contributions WHERE id = ?", params: [toDelete.id] },
    ]);
    setToDelete(null);
  };

  return (
    <>
      <PageHeader
        title="Cotisations mensuelles"
        description="Enregistrement des versements et suivi des échéances"
        action={
          <Button onClick={openCreate} disabled={members.length === 0}>
            <Plus className="h-4 w-4" />
            Nouvelle cotisation
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={`Cotisations de ${formatPeriod(period)}`} value={formatMoney(total)} icon={CircleDollarSign} />
        <StatCard label="Versements enregistrés" value={String(periodContributions.length)} icon={CalendarDays} tone="info" />
        <StatCard label="En retard" value={String(late.length)} hint={formatMoney(late.reduce((sum, item) => sum + item.montant, 0))} icon={Clock3} tone="warning" />
      </div>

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
          onChange={(event) => setStatusFilter(event.target.value as typeof statusFilter)}
          className="w-auto min-w-40"
          aria-label="Filtrer par statut"
        >
          <option value="tous">Tous les statuts</option>
          <option value="payee">Payées</option>
          <option value="en_retard">En retard</option>
        </Select>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={CircleDollarSign}
          title="Aucune cotisation pour cette période"
          description="Saisissez la cotisation d'un membre ou sélectionnez un autre mois."
          actionLabel={members.length > 0 ? "Ajouter une cotisation" : undefined}
          onAction={members.length > 0 ? openCreate : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-3">Membre</th>
                <th className="px-5 py-3">Montant</th>
                <th className="px-5 py-3">Date de cotisation</th>
                <th className="px-5 py-3">Date limite</th>
                <th className="px-5 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-muted/40">
                  <td className="px-5 py-3 font-semibold">{fullName({ nom: item.member_nom ?? "", prenoms: item.member_prenoms })}</td>
                  <td className="px-5 py-3 font-semibold tabular-nums">{formatMoney(item.montant)}</td>
                  <td className="px-5 py-3 text-muted-foreground">{formatDate(item.date_cotisation)}</td>
                  <td className="px-5 py-3 text-muted-foreground">{formatDate(item.date_limite)}</td>
                  <td className="px-5 py-3">
                    <Badge tone={item.statut === "payee" ? "success" : "warning"}>
                      {item.statut === "payee" ? "Payée" : "En retard"}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setToDelete(item)}
                      aria-label="Supprimer la cotisation"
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
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nouvelle cotisation"
        description={`Période : ${formatPeriod(form.date_cotisation.slice(0, 7) || period)}`}
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="contribution-form">Enregistrer la cotisation</Button>
          </>
        }
      >
        <form id="contribution-form" onSubmit={saveContribution} className="grid gap-4 sm:grid-cols-2">
          <Field label="Membre" required className="sm:col-span-2">
            <Select
              value={form.member_id}
              onChange={(event) => setForm({ ...form, member_id: event.target.value })}
              required
            >
              <option value="">Choisir un membre</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>{fullName(member)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Montant" required>
            <Input
              type="number"
              min="1"
              step="1"
              value={form.montant}
              onChange={(event) => setForm({ ...form, montant: event.target.value })}
              required
            />
          </Field>
          <Field label="Date de cotisation" required>
            <Input
              type="date"
              value={form.date_cotisation}
              onChange={(event) => setForm({ ...form, date_cotisation: event.target.value })}
              required
            />
          </Field>
          <Field label="Date limite" required hint="Une cotisation saisie après cette date est marquée en retard.">
            <Input
              type="date"
              value={form.date_limite}
              onChange={(event) => setForm({ ...form, date_limite: event.target.value })}
              required
            />
          </Field>
          <Field label="Note (facultatif)" className="sm:col-span-2">
            <Textarea
              value={form.note}
              onChange={(event) => setForm({ ...form, note: event.target.value })}
              rows={2}
            />
          </Field>
          {form.date_cotisation && form.date_limite ? (
            <p
              className={cn(
                "sm:col-span-2 rounded-xl px-3 py-2 text-sm",
                form.date_cotisation > form.date_limite
                  ? "bg-warning/10 text-warning"
                  : "bg-success/10 text-success",
              )}
            >
              {form.date_cotisation > form.date_limite
                ? "Cette cotisation sera enregistrée comme en retard."
                : "Cette cotisation sera enregistrée comme payée dans les délais."}
            </p>
          ) : null}
          {formError ? (
            <p className="sm:col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p>
          ) : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Supprimer cette cotisation ?"
        message="Le versement correspondant sera également retiré des mouvements de caisse."
        confirmLabel="Supprimer"
        onCancel={() => setToDelete(null)}
        onConfirm={deleteContribution}
      />
    </>
  );
}
