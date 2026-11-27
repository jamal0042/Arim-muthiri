"use client";

import { CheckCircle2, HeartHandshake, Plus, Trash2 } from "lucide-react";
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
import { useAids, useMembers } from "@/lib/db/hooks";
import type { Aid, AideStatut, AideType } from "@/lib/types";
import { createId, formatDate, formatMoney, fullName, toISODate } from "@/lib/utils";

const typeLabels: Record<AideType, string> = { dote: "Dot", mariage: "Mariage", deuil: "Deuil" };
const statusLabels: Record<AideStatut, string> = {
  en_cours: "En cours",
  verse: "Versée",
  cloture: "Clôturée",
};

type FormState = {
  type: AideType;
  member_id: string;
  beneficiaire: string;
  montant: string;
  date_aide: string;
  description: string;
  statut: AideStatut;
  createTransaction: boolean;
};

function emptyForm(memberId: string): FormState {
  return {
    type: "dote",
    member_id: memberId,
    beneficiaire: "",
    montant: "",
    date_aide: toISODate(),
    description: "",
    statut: "en_cours",
    createTransaction: true,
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

  const filtered = aids.filter((aid) => filter === "tous" || aid.type === filter);
  const total = aids.reduce((sum, aid) => sum + aid.montant, 0);
  const paid = aids.filter((aid) => aid.statut === "verse").reduce((sum, aid) => sum + aid.montant, 0);
  const ongoing = aids.filter((aid) => aid.statut === "en_cours");

  const saveAid = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(form.montant);
    if (!form.member_id || !form.beneficiaire.trim()) {
      setFormError("Sélectionnez un membre et indiquez le bénéficiaire.");
      return;
    }
    if (!Number.isFinite(amount) || amount < 0 || !form.date_aide) {
      setFormError("Vérifiez le montant et la date de l'aide.");
      return;
    }

    const id = createId();
    const statements = [
      {
        sql: `INSERT INTO aids (id, type, member_id, beneficiaire, montant, date_aide, description, statut, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        params: [id, form.type, form.member_id, form.beneficiaire.trim(), amount, form.date_aide, form.description.trim(), form.statut, toISODate()] as (string | number)[],
      },
    ];
    if (form.createTransaction && amount > 0) {
      statements.push({
        sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
              VALUES (?, 'sortie', 'aide', ?, ?, ?, ?, ?, ?)`,
        params: [
          createId(),
          amount,
          form.date_aide,
          `Aide ${typeLabels[form.type]} — ${form.beneficiaire.trim()}`,
          form.member_id,
          id,
          toISODate(),
        ] as (string | number)[],
      });
    }
    runBatch(statements);
    setModalOpen(false);
  };

  const markAsPaid = (aid: Aid) => {
    const existing = query<{ id: string }>("SELECT id FROM transactions WHERE reference_id = ? LIMIT 1", [aid.id]);
    const statements: { sql: string; params: (string | number)[] }[] = [
      { sql: "UPDATE aids SET statut = 'verse' WHERE id = ?", params: [aid.id] },
    ];
    if (existing.length === 0 && aid.montant > 0) {
      statements.push({
        sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
              VALUES (?, 'sortie', 'aide', ?, ?, ?, ?, ?, ?)`,
        params: [createId(), aid.montant, toISODate(), `Aide ${typeLabels[aid.type]} — ${aid.beneficiaire}`, aid.member_id, aid.id, toISODate()],
      });
    }
    runBatch(statements);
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
          <Button
            onClick={() => {
              setForm(emptyForm(members[0]?.id ?? ""));
              setFormError("");
              setModalOpen(true);
            }}
            disabled={members.length === 0}
          >
            <Plus className="h-4 w-4" />
            Déclarer une aide
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Aides enregistrées" value={String(aids.length)} icon={HeartHandshake} />
        <StatCard label="Montant total" value={formatMoney(total)} icon={HeartHandshake} tone="info" />
        <StatCard label="Montant versé" value={formatMoney(paid)} icon={CheckCircle2} tone="success" />
        <StatCard label="Aides en cours" value={String(ongoing.length)} icon={HeartHandshake} tone="warning" />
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
          onAction={members.length > 0 ? () => { setForm(emptyForm(members[0]?.id ?? "")); setModalOpen(true); } : undefined}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Cas</th>
                <th className="px-5 py-3">Membre</th>
                <th className="px-5 py-3">Bénéficiaire</th>
                <th className="px-5 py-3">Montant</th>
                <th className="px-5 py-3">Statut</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((aid) => (
                <tr key={aid.id} className="transition-colors hover:bg-muted/40">
                  <td className="px-5 py-3 text-muted-foreground">{formatDate(aid.date_aide)}</td>
                  <td className="px-5 py-3"><Badge tone="primary">{typeLabels[aid.type]}</Badge></td>
                  <td className="px-5 py-3 text-muted-foreground">{fullName({ nom: aid.member_nom ?? "", prenoms: aid.member_prenoms })}</td>
                  <td className="px-5 py-3 font-medium">{aid.beneficiaire}</td>
                  <td className="px-5 py-3 font-semibold tabular-nums">{formatMoney(aid.montant)}</td>
                  <td className="px-5 py-3">
                    <Badge tone={aid.statut === "verse" ? "success" : aid.statut === "cloture" ? "neutral" : "warning"}>
                      {statusLabels[aid.statut]}
                    </Badge>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <div className="flex justify-end gap-1">
                      {aid.statut === "en_cours" ? (
                        <Button variant="ghost" size="sm" onClick={() => markAsPaid(aid)} className="text-success">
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
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Déclarer une aide"
        description="Dot, mariage ou deuil — la sortie de caisse peut être enregistrée automatiquement."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="aid-form">Enregistrer l&apos;aide</Button>
          </>
        }
      >
        <form id="aid-form" onSubmit={saveAid} className="grid gap-4 sm:grid-cols-2">
          <Field label="Cas" required>
            <Select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value as AideType })}>
              <option value="dote">Dot</option>
              <option value="mariage">Mariage</option>
              <option value="deuil">Deuil</option>
            </Select>
          </Field>
          <Field label="Date de l'aide" required>
            <Input type="date" value={form.date_aide} onChange={(event) => setForm({ ...form, date_aide: event.target.value })} required />
          </Field>
          <Field label="Membre concerné" required className="sm:col-span-2">
            <Select value={form.member_id} onChange={(event) => setForm({ ...form, member_id: event.target.value })} required>
              <option value="">Choisir un membre</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>{fullName(member)}</option>
              ))}
            </Select>
          </Field>
          <Field label="Bénéficiaire" required className="sm:col-span-2">
            <Input value={form.beneficiaire} onChange={(event) => setForm({ ...form, beneficiaire: event.target.value })} required />
          </Field>
          <Field label="Montant" required>
            <Input type="number" min="0" step="1" value={form.montant} onChange={(event) => setForm({ ...form, montant: event.target.value })} required />
          </Field>
          <Field label="Statut">
            <Select value={form.statut} onChange={(event) => setForm({ ...form, statut: event.target.value as AideStatut })}>
              <option value="en_cours">En cours</option>
              <option value="verse">Versée</option>
              <option value="cloture">Clôturée</option>
            </Select>
          </Field>
          <Field label="Description" className="sm:col-span-2">
            <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} rows={2} />
          </Field>
          <label className="flex items-center gap-2 sm:col-span-2 text-sm">
            <input
              type="checkbox"
              checked={form.createTransaction}
              onChange={(event) => setForm({ ...form, createTransaction: event.target.checked })}
              className="h-4 w-4 accent-[var(--primary)]"
            />
            Enregistrer une sortie de caisse correspondante
          </label>
          {formError ? <p className="sm:col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p> : null}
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
