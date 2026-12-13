"use client";

import { Database, Download, Info, RotateCcw, Sparkles, Upload, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { useDatabase } from "@/components/providers/database-provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Field, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { useAids, useAssets, useContributions, useMembers, useSettings, useTransactions } from "@/lib/db/hooks";
import { seedDemoData } from "@/lib/db/seed";
import {
  EMPTY_RESPONSABLES,
  RESPONSABLES_KEYS,
  responsablesFromSettings,
  type Responsables,
} from "@/lib/settings";

function downloadBytes(bytes: Uint8Array, filename: string): void {
  const blob = new Blob([bytes as BlobPart], { type: "application/x-sqlite3" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export default function ParametresPage() {
  const { ready, exportData, importData, reset, runBatch } = useDatabase();
  const members = useMembers();
  const contributions = useContributions();
  const transactions = useTransactions();
  const aids = useAids();
  const assets = useAssets();
  const settings = useSettings();
  const fileRef = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [demoOpen, setDemoOpen] = useState(false);
  const [responsables, setResponsables] = useState<Responsables>(EMPTY_RESPONSABLES);
  const responsablesLoaded = useRef(false);

  useEffect(() => {
    if (!ready || responsablesLoaded.current) return;
    responsablesLoaded.current = true;
    setResponsables(responsablesFromSettings(settings));
  }, [ready, settings]);

  const updateResponsable = (field: keyof Responsables, value: string) => {
    setResponsables((previous) => ({ ...previous, [field]: value }));
  };

  const handleSaveResponsables = () => {
    const trimmed: Responsables = {
      secretaireNom: responsables.secretaireNom.trim(),
      secretaireTelephone: responsables.secretaireTelephone.trim(),
      presidentNom: responsables.presidentNom.trim(),
      presidentTelephone: responsables.presidentTelephone.trim(),
    };
    runBatch(
      (Object.keys(RESPONSABLES_KEYS) as (keyof Responsables)[]).map((field) => ({
        sql: "INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)",
        params: [RESPONSABLES_KEYS[field], trimmed[field]] as (string | number)[],
      })),
    );
    setResponsables(trimmed);
    setMessage("Responsables enregistrés. Ils apparaîtront automatiquement sur les rapports.");
    setError("");
  };

  const bytes = exportData();
  const sizeKb = bytes ? Math.round(bytes.byteLength / 1024) : 0;

  const handleExport = () => {
    if (!bytes) {
      setError("La base n'est pas encore prête.");
      return;
    }
    downloadBytes(bytes, `mutualite-${new Date().toISOString().slice(0, 10)}.sqlite`);
    setMessage("Sauvegarde SQLite téléchargée.");
    setError("");
  };

  const handleImport = async (file: File | undefined) => {
    if (!file) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const buffer = await file.arrayBuffer();
      await importData(new Uint8Array(buffer));
      setMessage("Base de données importée avec succès.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Fichier SQLite invalide.");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleReset = async () => {
    setBusy(true);
    try {
      await reset();
      setMessage("Base réinitialisée. Vous pouvez recommencer avec des données propres.");
      setResetOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Réinitialisation impossible.");
    } finally {
      setBusy(false);
    }
  };

  const handleDemo = () => {
    seedDemoData(runBatch);
    setDemoOpen(false);
    setMessage("Données de démonstration chargées.");
  };

  return (
    <>
      <PageHeader title="Paramètres" description="Apparence, sauvegarde et restauration des données" />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Apparence</CardTitle>
            <CardDescription>Choisissez le thème de l&apos;application</CardDescription>
          </CardHeader>
          <CardContent>
            <ThemeSwitcher />
            <p className="mt-4 text-xs text-muted-foreground">
              Le mode « Système » suit automatiquement le thème de votre appareil.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>État de la base</CardTitle>
            <CardDescription>Stockage SQLite local sur cet appareil</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3 rounded-xl bg-muted/60 p-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Database className="h-5 w-5" />
              </div>
              <div className="flex-1">
                <p className="text-sm font-semibold">Base embarquée SQLite</p>
                <p className="text-xs text-muted-foreground">Taille actuelle : {sizeKb} Ko</p>
              </div>
              <Badge tone="success">Active</Badge>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
              {[
                ["Membres", members.length],
                ["Cotisations", contributions.length],
                ["Mouvements", transactions.length],
                ["Aides", aids.length],
                ["Biens", assets.length],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl border border-border p-3">
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="mt-1 font-semibold tabular-nums">{value}</p>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Responsables</CardTitle>
          <CardDescription>
            Enregistrez la secrétaire et le président : leurs noms (et le numéro de la secrétaire)
            apparaîtront automatiquement sur les rapports.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nom de la secrétaire">
              <Input
                value={responsables.secretaireNom}
                onChange={(event) => updateResponsable("secretaireNom", event.target.value)}
                placeholder="Ex. Aminata Mukendi"
              />
            </Field>
            <Field label="Numéro de la secrétaire">
              <Input
                value={responsables.secretaireTelephone}
                onChange={(event) => updateResponsable("secretaireTelephone", event.target.value)}
                placeholder="+243 81 234 56 78"
                inputMode="tel"
              />
            </Field>
            <Field label="Nom du président">
              <Input
                value={responsables.presidentNom}
                onChange={(event) => updateResponsable("presidentNom", event.target.value)}
                placeholder="Ex. Moussa Kabeya"
              />
            </Field>
            <Field label="Numéro du président">
              <Input
                value={responsables.presidentTelephone}
                onChange={(event) => updateResponsable("presidentTelephone", event.target.value)}
                placeholder="+243 82 000 00 00"
                inputMode="tel"
              />
            </Field>
          </div>
          <div className="mt-4 flex justify-end">
            <Button onClick={handleSaveResponsables}>
              <Users className="h-4 w-4" />
              Enregistrer les responsables
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Données</CardTitle>
          <CardDescription>Exportez, restaurez ou réinitialisez la base de données</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2">
            <Button variant="outline" className="justify-start" onClick={handleExport}>
              <Download className="h-4 w-4" />
              Exporter la base (.sqlite)
            </Button>
            <Button variant="outline" className="justify-start" onClick={() => fileRef.current?.click()} disabled={busy}>
              <Upload className="h-4 w-4" />
              Importer une sauvegarde
            </Button>
            <input
              ref={fileRef}
              type="file"
              accept=".sqlite,.sqlite3,.db,application/octet-stream"
              className="hidden"
              onChange={(event) => void handleImport(event.target.files?.[0])}
            />
            <Button variant="outline" className="justify-start" onClick={() => setDemoOpen(true)}>
              <Sparkles className="h-4 w-4" />
              Charger des données d&apos;exemple
            </Button>
            <Button variant="outline" className="justify-start text-destructive" onClick={() => setResetOpen(true)}>
              <RotateCcw className="h-4 w-4" />
              Réinitialiser la base
            </Button>
          </div>
          {message ? <p className="mt-4 rounded-xl bg-success/10 px-3 py-2 text-sm text-success">{message}</p> : null}
          {error ? <p className="mt-4 rounded-xl bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</p> : null}
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>À propos</CardTitle>
          <CardDescription>Mutualité — application progressive</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p className="flex items-start gap-2">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            Installez l&apos;application depuis le navigateur (« Ajouter à l&apos;écran d&apos;accueil ») pour l&apos;utiliser hors connexion.
          </p>
          <p className="flex items-start gap-2">
            <Database className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            Les données ne quittent pas l&apos;appareil. Exportez régulièrement une sauvegarde SQLite.
          </p>
          <p className="text-xs">Version 0.1.0 — SQLite embarqué (WASM) · Next.js · PWA</p>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={resetOpen}
        title="Réinitialiser la base ?"
        message="Toutes les données (membres, cotisations, aides, biens et mouvements) seront supprimées définitivement sur cet appareil."
        confirmLabel="Réinitialiser"
        busy={busy}
        onCancel={() => setResetOpen(false)}
        onConfirm={() => void handleReset()}
      />
      <ConfirmDialog
        open={demoOpen}
        title="Charger des données d'exemple ?"
        message="Des membres, cotisations, aides et biens fictifs seront ajoutés à la base actuelle."
        confirmLabel="Charger l'exemple"
        onCancel={() => setDemoOpen(false)}
        onConfirm={handleDemo}
      />
    </>
  );
}
