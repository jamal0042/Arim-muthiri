"use client";

import { ArrowDownLeft, ArrowLeftRight, ArrowUpRight, Plus, Trash2 } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { useDatabase } from "@/components/providers/database-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { EmptyState } from "@/components/ui/empty-state";
import { Field, Input, Select } from "@/components/ui/field";
import { Modal } from "@/components/ui/modal";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useMembers, useTransactions } from "@/lib/db/hooks";
import type { Transaction } from "@/lib/types";
import { cn, createId, formatDate, formatMoney, fullName, toISODate } from "@/lib/utils";

const categories = ["adhesion", "cotisation", "location", "aide", "achat", "don", "autre"];

type FormState = {
  type: "entree" | "sortie";
  categorie: string;
  montant: string;
  date_operation: string;
  description: string;
  member_id: string;
};

function emptyForm(): FormState {
  return {
    type: "entree",
    categorie: "autre",
    montant: "",
    date_operation: toISODate(),
    description: "",
    member_id: "",
  };
}

export default function MouvementsPage() {
  const { execute } = useDatabase();
  const transactions = useTransactions();
  const members = useMembers(true);
  const [filter, setFilter] = useState<"tous" | "entree" | "sortie">("tous");
  const [modalOpen, setModalOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Transaction | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [formError, setFormError] = useState("");

  const filtered = useMemo(
    () => transactions.filter((item) => filter === "tous" || item.type === filter),
    [transactions, filter],
  );
  const entries = transactions.filter((item) => item.type === "entree").reduce((sum, item) => sum + item.montant, 0);
  const exits = transactions.filter((item) => item.type === "sortie").reduce((sum, item) => sum + item.montant, 0);

  const save = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(form.montant);
    if (!Number.isFinite(amount) || amount <= 0) {
      setFormError("Le montant doit être supérieur à zéro.");
      return;
    }
    if (!form.description.trim() || !form.date_operation) {
      setFormError("Renseignez une description et une date.");
      return;
    }
    execute(
      `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, '', ?)`,
      [
        createId(),
        form.type,
        form.categorie,
        amount,
        form.date_operation,
        form.description.trim(),
        form.member_id || null,
        toISODate(),
      ],
    );
    setModalOpen(false);
  };

  return (
    <>
      <PageHeader
        title="Mouvements de caisse"
        description="Entrées, sorties et flux de circulation de l'argent"
        action={
          <Button onClick={() => { setForm(emptyForm()); setFormError(""); setModalOpen(true); }}>
            <Plus className="h-4 w-4" />
            Nouveau mouvement
          </Button>
        }
      />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Entrées" value={formatMoney(entries)} icon={ArrowDownLeft} tone="success" />
        <StatCard label="Sorties" value={formatMoney(exits)} icon={ArrowUpRight} tone="danger" />
        <StatCard label="Solde disponible" value={formatMoney(entries - exits)} icon={ArrowLeftRight} tone="info" />
      </div>

      <div className="mt-6 mb-4 flex gap-2">
        {([
          ["tous", "Tous"],
          ["entree", "Entrées"],
          ["sortie", "Sorties"],
        ] as const).map(([value, label]) => (
          <Button
            key={value}
            variant={filter === value ? "primary" : "outline"}
            size="sm"
            onClick={() => setFilter(value)}
          >
            {label}
          </Button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={ArrowLeftRight}
          title="Aucun mouvement"
          description="Les adhésions, cotisations et aides créent automatiquement des mouvements. Vous pouvez aussi en saisir manuellement."
          actionLabel="Ajouter un mouvement"
          onAction={() => { setForm(emptyForm()); setFormError(""); setModalOpen(true); }}
        />
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-border bg-card shadow-sm">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="bg-muted/50 text-xs font-semibold text-muted-foreground uppercase">
              <tr>
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Description</th>
                <th className="px-5 py-3">Catégorie</th>
                <th className="px-5 py-3">Membre</th>
                <th className="px-5 py-3">Type</th>
                <th className="px-5 py-3 text-right">Montant</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((item) => (
                <tr key={item.id} className="transition-colors hover:bg-muted/40">
                  <td className="px-5 py-3 text-muted-foreground">{formatDate(item.date_operation)}</td>
                  <td className="px-5 py-3 font-medium">{item.description}</td>
                  <td className="px-5 py-3 capitalize text-muted-foreground">{item.categorie}</td>
                  <td className="px-5 py-3 text-muted-foreground">
                    {item.member_id ? fullName({ nom: item.member_nom ?? "", prenoms: item.member_prenoms }) : "—"}
                  </td>
                  <td className="px-5 py-3">
                    <Badge tone={item.type === "entree" ? "success" : "danger"}>
                      {item.type === "entree" ? "Entrée" : "Sortie"}
                    </Badge>
                  </td>
                  <td className={cn("px-5 py-3 text-right font-semibold tabular-nums", item.type === "entree" ? "text-success" : "text-destructive")}>
                    {item.type === "entree" ? "+" : "−"}
                    {formatMoney(item.montant)}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setToDelete(item)}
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
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Nouveau mouvement"
        description="Saisissez une entrée ou une sortie de caisse."
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>Annuler</Button>
            <Button type="submit" form="movement-form">Enregistrer</Button>
          </>
        }
      >
        <form id="movement-form" onSubmit={save} className="grid gap-4 sm:grid-cols-2">
          <Field label="Type" required>
            <Select
              value={form.type}
              onChange={(event) => setForm({ ...form, type: event.target.value as FormState["type"] })}
            >
              <option value="entree">Entrée</option>
              <option value="sortie">Sortie</option>
            </Select>
          </Field>
          <Field label="Catégorie" required>
            <Select value={form.categorie} onChange={(event) => setForm({ ...form, categorie: event.target.value })}>
              {categories.map((category) => (
                <option key={category} value={category}>{category}</option>
              ))}
            </Select>
          </Field>
          <Field label="Montant" required>
            <Input type="number" min="1" step="1" value={form.montant} onChange={(event) => setForm({ ...form, montant: event.target.value })} required />
          </Field>
          <Field label="Date" required>
            <Input type="date" value={form.date_operation} onChange={(event) => setForm({ ...form, date_operation: event.target.value })} required />
          </Field>
          <Field label="Description" required className="sm:col-span-2">
            <Input value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} required />
          </Field>
          <Field label="Membre associé (facultatif)" className="sm:col-span-2">
            <Select value={form.member_id} onChange={(event) => setForm({ ...form, member_id: event.target.value })}>
              <option value="">Aucun membre</option>
              {members.map((member) => (
                <option key={member.id} value={member.id}>{fullName(member)}</option>
              ))}
            </Select>
          </Field>
          {formError ? (
            <p className="sm:col-span-2 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{formError}</p>
          ) : null}
        </form>
      </Modal>

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Supprimer ce mouvement ?"
        message="Le montant sera retiré du solde de la caisse."
        confirmLabel="Supprimer"
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) execute("DELETE FROM transactions WHERE id = ?", [toDelete.id]);
          setToDelete(null);
        }}
      />
    </>
  );
}
