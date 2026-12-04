"use client";

import { CheckCircle2, Clock3, HeartHandshake, Plus, Trash2 } from "lucide-react";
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
import { aideDateVersement, aideStatut, aideStatutLabels, aideTone, isAidPaid } from "@/lib/aids";
import { useAids, useMembers } from "@/lib/db/hooks";
import type { Aid, AideType } from "@/lib/types";
import {
  cn,
  createId,
  currentPeriod,
  formatDate,
  formatMoney,
  fullName,
  lastDayOfMonth,
  toISODate,
} from "@/lib/utils";

const typeLabels: Record<AideType, string> = { dote: "Dot", mariage: "Mariage", deuil: "Deuil" };

type FormState = {
  type: AideType;
  member_id: string;
  beneficiaire: string;
  montant: string;
  date_aide: string;
  date_limite: string;
  description: string;
};

function emptyForm(memberId: string): FormState {
  return {
    type: "dote",
    member_id: memberId,
    beneficiaire: "",
    montant: "",
    date_aide: toISODate(),
    date_limite: lastDayOfMonth(currentPeriod()),
    description: "",
  };
}

export default function AidesPage() {
  const { runBatch, query } = useDatabase();
  const aids = useAids();
  const members = useMembers(true);
  const [filter, setFilter] = useState<"tous" | AideType>("tous");
  const [modalOpen, setModalOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Aid | null>(null);
  const [form, setForm] = useState<FormState>(() => emptyForm(""));
  const [formError, setFormError] = useState("");
  const [paymentTarget, setPaymentTarget] = useState<Aid | null>(null);
  const [paymentDate, setPaymentDate] = useState(toISODate);
  const [paymentError, setPaymentError] = useState("");

  const filtered = aids.filter((aid) => filter === "tous" || aid.type === filter);
  const total = aids.reduce((sum, aid) => sum + aid.montant, 0);
  const paidRows = aids.filter(isAidPaid);
  const paid = paidRows.reduce((sum, aid) => sum + aid.montant, 0);
  const pendingRows = aids.filter((aid) => !isAidPaid(aid) && aid.statut !== "cloture");
  const lateRows = pendingRows.filter((aid) => aideStatut(aid) === "en_retard");

  const openCreate = () => {
    setForm(emptyForm(members[0]?.id ?? ""));
    setFormError("");
    setModalOpen(true);
  };

  const saveAid = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(form.montant);
    if (!form.member_id || !form.beneficiaire.trim()) {
      setFormError("Sélectionnez un membre et indiquez le bénéficiaire.");
      return;
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Le montant doit être supérieur à zéro.");
      return;
    }
    if (!form.date_aide) {
      setFormError("Renseignez la date de l'aide.");
      return;
    }
    if (!form.date_limite) {
      setFormError("Renseignez la date limite.");
      return;
    }
    if (form.date_limite < form.date_aide) {
      setFormError("La date limite ne peut pas être antérieure à la date de l'aide.");
      return;
    }

    runBatch([
      {
        sql: `INSERT INTO aids (id, type, member_id, beneficiaire, montant, date_aide, date_limite, date_versement, description, statut, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, '', ?, 'en_cours', ?)`,
        params: [
          createId(),
          form.type,
          form.member_id,
          form.beneficiaire.trim(),
          amount,
          form.date_aide,
          form.date_limite,
          form.description.trim(),
          toISODate(),
        ] as (string | number)[],
      },
    ]);
    setModalOpen(false);
  };

  const openPayment = (aid: Aid) => {
    setPaymentTarget(aid);
    setPaymentDate(toISODate());
    setPaymentError("");
  };

  const savePayment = (event: FormEvent) => {
    event.preventDefault();
    if (!paymentTarget) return;
    const current = aids.find((aid) => aid.id === paymentTarget.id);
    if (!current || isAidPaid(current)) {
      setPaymentError("Cette aide a déjà été versée.");
      return;
    }
    const date = paymentDate || toISODate();
    const statut = current.date_limite && date > current.date_limite ? "en_retard" : "verse";
    const existing = query<{ id: string }>("SELECT id FROM transactions WHERE reference_id = ? LIMIT 1", [current.id]);
    const statements: { sql: string; params: (string | number)[] }[] = [
      {
        sql: "UPDATE aids SET date_versement = ?, statut = ? WHERE id = ?",
        params: [date, statut, current.id],
      },
    ];
    if (existing.length === 0 && current.montant > 0) {
      statements.push({
        sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
              VALUES (?, 'sortie', 'aide', ?, ?, ?, ?, ?, ?)`,
        params: [
          createId(),
          current.montant,
          date,
          `Aide ${typeLabels[current.type]} — ${current.beneficiaire}`,
          current.member_id,
          current.id,
          toISODate(),
        ],
      });
    }
    runBatch(statements);
    setPaymentTarget(null);
  };

  const deleteAid = () => {
    if (!toDelete) return;
    runBatch([
      { sql: "DELETE FROM transactions WHERE reference_id = ?", params: [toDelete.id] },
      { sql: "DELETE FROM aids WHERE id = ?", params: [toDelete.id] },
    ]);
    setToDelete(null);
  };

  return (
    <>
      <PageHeader
        title="Aides aux membres"
        description="Suivi des cas de dot, de mariage et de deuil"
        action={
          <Button onClick={openCreate} disabled={members.length === 0}>
            <Plus className="h-4 w-4" />
            Déclarer une aide
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Aides enregistrées" value={String(aids.length)} icon={HeartHandshake} />
        <StatCard label="Montant total" value={formatMoney(total)} icon={HeartHandshake} tone="info" />
        <StatCard
          label="Montant versé"
          value={formatMoney(paid)}
          hint={`${paidRows.length} versement(s)`}
          icon={CheckCircle2}
          tone="success"
        />
        <StatCard
          label="En attente"
          value={String(pendingRows.length)}
          hint={formatMoney(pendingRows.reduce((sum, aid) => sum + aid.montant, 0))}
          icon={HeartHandshake}
          tone="warning"
        />
        <StatCard
          label="En retard"
          value={String(lateRows.length)}
          hint={formatMoney(lateRows.reduce((sum, aid) => sum + aid.montant, 0))}
          icon={Clock3}
          tone="danger"
        />
      </div>

      <div className="mt-6 mb-4 flex flex-wrap gap-2">
        {(["tous", "dote", "mariage", "deuil"] as const).map((value) => (
          <Button key={value} variant={filter === value ? "primary" : "outline"} size="sm" onClick={() => setFilter(value)}>
            {value === "tous" ? "Toutes" : typeLabels[value]}
          </Button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={HeartHandshake}
          title="Aucune aide enregistrée"
          description="Déclarez les aides accordées aux membres pour la dot, le mariage ou un deuil."
          actionLabel={members.length > 0 ? "Déclarer une aide" : undefined}
          onAction={members.length > 0 ? openCreate : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Date limite</th>
                <th className="px-5 py-3">Cas</th>
                <th className="px-5 py-3">Membre</th>
                <th className="px-5 py-3">Bénéficiaire</th>
                <th className="px-5 py-3">Montant</th>
                <th className="px-5 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((aid) => {
                const statut = aideStatut(aid);
                return (
                  <tr key={aid.id} className="transition-colors hover:bg-muted/40">
                    <td className="px-5 py-3 text-muted-foreground">{formatDate(aid.date_aide)}</td>
                    <td className="px-5 py-3 text-muted-foreground">{formatDate(aid.date_limite)}</td>
                    <td className="px-5 py-3"><Badge tone="primary">{typeLabels[aid.type]}</Badge></td>
                    <td className="px-5 py-3 text-muted-foreground">{fullName({ nom: aid.member_nom ?? "", prenoms: aid.member_prenoms })}</td>
                    <td className="px-5 py-3 font-medium">{aid.beneficiaire}</td>
                    <td className="px-5 py-3 font-semibold tabular-nums">{formatMoney(aid.montant)}</td>
                    <td className="px-5 py-3">
                      <Badge tone={aideTone(statut)}>{aideStatutLabels[statut]}</Badge>
                    </td>
                    <td className="px-5 py-3 text-right">
                      <div className="flex justify-end gap-1">
                        {!isAidPaid(aid) && aid.statut !== "cloture" ? (
                          <Button variant="outline" size="sm" onClick={() => openPayment(aid)}>
                            <CheckCircle2 className="h-4 w-4" />
                            Verser
                          </Button>
                        ) : null}
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setToDelete(aid)}
                          aria-label="Supprimer l'aide"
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
        title="Déclarer une aide"
        description="L'aide est associée à un membre et créée en attente de versement."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="aid-form">Créer l&apos;aide</Button>
          </>
        }
      >
        <form id="aid-form" onSubmit={saveAid} className="grid gap-4 sm:grid-cols-2">
          <Field label="Membre concerné" required className="sm:col-span-2">
            <Select value={form.member_id} onChange={(event) => setForm({ ...form, member_id: event.target.value })} required>
              <option value="">Choisir un membre</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>{fullName(member)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Cas" required>
            <Select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as AideType })}>
              <option value="dote">Dot</option>
              <option value="mariage">Mariage</option>
              <option value="deuil">Deuil</option>
            </Select>
          </Field>
          <Field label="Bénéficiaire" required>
            <Input value={form.beneficiaire} onChange={(event) => setForm({ ...form, beneficiaire: event.target.value })} required />
          </Field>
          <Field label="Montant" required>
            <Input type="number" min="1" step="1" value={form.montant} onChange={(event) => setForm({ ...form, montant: event.target.value })} required />
          </Field>
          <Field label="Date de l'aide" required>
            <Input type="date" value={form.date_aide} onChange={(event) => setForm({ ...form, date_aide: event.target.value })} required />
          </Field>
          <Field label="Date limite" required hint="Le retard est calculé à partir de cette date.">
            <Input type="date" value={form.date_limite} onChange={(event) => setForm({ ...form, date_limite: event.target.value })} required />
          </Field>
          <Field label="Description (facultatif)" className="sm:col-span-2">
            <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={2} />
          </Field>
          <p className="sm:col-span-2 rounded-xl bg-primary/10 px-3 py-2 text-sm text-primary">
            L&apos;aide sera créée en attente de versement. La sortie de caisse sera enregistrée lors du versement.
          </p>
          {formError ? <p className="sm:col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p> : null}
        </form>
      </Modal>

      <Modal
        open={Boolean(paymentTarget)}
        onClose={() => setPaymentTarget(null)}
        title="Enregistrer le versement"
        description={
          paymentTarget
            ? `${paymentTarget.beneficiaire} · ${formatMoney(paymentTarget.montant)} · échéance ${formatDate(paymentTarget.date_limite)}`
            : ""
        }
        footer={
          <>
            <Button variant="outline" onClick={() => setPaymentTarget(null)}>Annuler</Button>
            <Button type="submit" form="aid-payment-form">Enregistrer le versement</Button>
          </>
        }
      >
        <form id="aid-payment-form" onSubmit={savePayment} className="grid gap-4">
          <Field label="Date du versement" required hint="Le statut est déterminé par rapport à l'échéance de l'aide.">
            <Input type="date" value={paymentDate} onChange={(event) => setPaymentDate(event.target.value)} required />
          </Field>
          {paymentTarget && paymentDate ? (
            <p
              className={cn(
                "rounded-xl px-3 py-2 text-sm",
                paymentTarget.date_limite && paymentDate > paymentTarget.date_limite
                  ? "bg-warning/10 text-warning"
                  : "bg-success/10 text-success",
              )}
            >
              {paymentTarget.date_limite && paymentDate > paymentTarget.date_limite
                ? "Ce versement sera enregistré comme en retard."
                : "Ce versement sera enregistré dans les délais."}
            </p>
          ) : null}
          {paymentTarget ? (
            <p className="text-xs text-muted-foreground">
              {aideDateVersement(paymentTarget)
                ? `Versement déjà enregistré le ${formatDate(aideDateVersement(paymentTarget))}.`
                : "Aucun versement enregistré pour cette aide."}
            </p>
          ) : null}
          {paymentError ? <p className="rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{paymentError}</p> : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Supprimer cette aide ?"
        message="Le mouvement de caisse associé sera également supprimé."
        confirmLabel="Supprimer"
        onCancel={() => setToDelete(null)}
        onConfirm={deleteAid}
      />
    </>
  );
}
