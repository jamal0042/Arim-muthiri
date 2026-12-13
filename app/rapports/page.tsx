"use client";

import { CalendarDays, ChartNoAxesCombined, Download, FileText } from "lucide-react";
import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, Input } from "@/components/ui/field";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { useAids, useAssetMovements, useContributions, useMembers, useSettings, useTransactions } from "@/lib/db/hooks";
import { aideStatut, aideStatutLabels, aideTone } from "@/lib/aids";
import {
  contributionStatut,
  contributionStatutLabels,
  contributionTone,
  isContributionPaid,
} from "@/lib/contributions";
import { downloadReportPdf } from "@/lib/report-pdf";
import { hasResponsables, responsablesFromSettings } from "@/lib/settings";
import type { AideType } from "@/lib/types";
import {
  cn,
  currentPeriod,
  currentYear,
  downloadText,
  escapeCsv,
  formatDate,
  formatMoney,
  formatPeriod,
  fullName,
  monthName,
} from "@/lib/utils";

const typeLabels: Record<AideType, string> = { dote: "Dot", mariage: "Mariage", deuil: "Deuil" };

export default function RapportsPage() {
  const contributions = useContributions();
  const transactions = useTransactions();
  const aids = useAids();
  const members = useMembers();
  const movements = useAssetMovements();
  const settings = useSettings();
  const responsables = responsablesFromSettings(settings);
  const [mode, setMode] = useState<"mois" | "annee">("mois");
  const [period, setPeriod] = useState(currentPeriod);
  const [year, setYear] = useState(currentYear);
  const [pdfBusy, setPdfBusy] = useState(false);

  const years = Array.from({ length: 7 }, (_, index) => currentYear() - 5 + index);

  const scoped = useMemo(() => {
    const match = (date: string) => (mode === "mois" ? date.startsWith(period) : date.startsWith(String(year)));
    return {
      contributions: contributions.filter((item) => match(item.periode)),
      transactions: transactions.filter((item) => match(item.date_operation)),
      aids: aids.filter((item) => match(item.date_aide)),
      members: members.filter((item) => match(item.date_adhesion)),
      locations: movements.filter(
        (item) => item.type === "retour" && item.etat_retour === "bon" && item.montant_location > 0 && match(item.date_mouvement),
      ),
    };
  }, [contributions, transactions, aids, members, movements, mode, period, year]);

  const paidContributions = scoped.contributions.filter(isContributionPaid);
  const totalContributions = paidContributions.reduce((sum, item) => sum + item.montant, 0);
  const entries = scoped.transactions.filter((item) => item.type === "entree").reduce((sum, item) => sum + item.montant, 0);
  const exits = scoped.transactions.filter((item) => item.type === "sortie").reduce((sum, item) => sum + item.montant, 0);
  const totalAids = scoped.aids.reduce((sum, item) => sum + item.montant, 0);
  const totalLocations = scoped.locations.reduce((sum, item) => sum + item.montant_location, 0);
  const aidsByType = (["dote", "mariage", "deuil"] as AideType[]).map((type) => ({
    type,
    count: scoped.aids.filter((aid) => aid.type === type).length,
    total: scoped.aids.filter((aid) => aid.type === type).reduce((sum, aid) => sum + aid.montant, 0),
  }));

  const monthly = Array.from({ length: 12 }, (_, index) => {
    const key = `${year}-${String(index + 1).padStart(2, "0")}`;
    return {
      key,
      label: monthName(index).slice(0, 3),
      total: contributions
        .filter((item) => item.periode === key && isContributionPaid(item))
        .reduce((sum, item) => sum + item.montant, 0),
    };
  });
  const maxMonthly = Math.max(...monthly.map((item) => item.total), 1);

  const title = mode === "mois" ? `Rapport de ${formatPeriod(period)}` : `Rapport annuel ${year}`;

  const exportCsv = () => {
    const signatureRows: (string | number)[][] = [];
    if (hasResponsables(responsables)) {
      if (responsables.secretaireNom || responsables.secretaireTelephone) {
        signatureRows.push([
          "La Secrétaire",
          [responsables.secretaireNom, responsables.secretaireTelephone ? `Tél. ${responsables.secretaireTelephone}` : ""]
            .filter(Boolean)
            .join(" — "),
        ]);
      }
      if (responsables.presidentNom || responsables.presidentTelephone) {
        signatureRows.push([
          "Le Président",
          [responsables.presidentNom, responsables.presidentTelephone ? `Tél. ${responsables.presidentTelephone}` : ""]
            .filter(Boolean)
            .join(" — "),
        ]);
      }
      if (signatureRows.length > 0) signatureRows.push([]);
    }

    const rows: (string | number)[][] = [
      ["RAPPORT MUTUALITE", title],
      [],
      ...signatureRows,
      ["Indicateur", "Valeur"],
      ["Cotisations", totalContributions],
      ["Entrees", entries],
      ["Sorties", exits],
      ["Solde", entries - exits],
      ["Aides", totalAids],
      ["Nouveaux membres", scoped.members.length],
      [],
      ["Type d'aide", "Nombre", "Montant"],
      ...aidsByType.map((item) => [typeLabels[item.type], item.count, item.total]),
      [],
      ["Date de paiement", "Date limite", "Membre", "Montant", "Statut"],
      ...scoped.contributions.map((item) => [
        item.date_cotisation,
        item.date_limite,
        fullName({ nom: item.member_nom ?? "", prenoms: item.member_prenoms }),
        item.montant,
        contributionStatutLabels[contributionStatut(item)],
      ]),
      [],
      ["Date", "Date limite", "Type", "Membre", "Beneficiaire", "Montant", "Statut"],
      ...scoped.aids.map((aid) => [
        aid.date_aide,
        aid.date_limite,
        typeLabels[aid.type],
        fullName({ nom: aid.member_nom ?? "", prenoms: aid.member_prenoms }),
        aid.beneficiaire,
        aid.montant,
        aideStatutLabels[aideStatut(aid)],
      ]),
    ];
    const csv = rows.map((row) => row.map(escapeCsv).join(";")).join("\n");
    downloadText(`rapport-${mode === "mois" ? period : year}.csv`, csv);
  };

  const exportPdf = async () => {
    setPdfBusy(true);
    try {
      await downloadReportPdf({
        reportTitle: title,
        periodLabel: mode === "mois" ? formatPeriod(period) : `Année ${year}`,
        generatedAt: new Date().toLocaleString("fr-CD", { dateStyle: "long", timeStyle: "short" }),
        summary: [
          { label: "Cotisations encaissées", value: formatMoney(totalContributions) },
          { label: "Entrées", value: formatMoney(entries) },
          { label: "Sorties", value: formatMoney(exits) },
          { label: "Solde", value: formatMoney(entries - exits) },
          { label: "Aides accordées", value: formatMoney(totalAids) },
          { label: "Locations encaissées", value: formatMoney(totalLocations) },
        ],
        signatures: hasResponsables(responsables)
          ? {
              secretaireNom: responsables.secretaireNom,
              secretaireTelephone: responsables.secretaireTelephone,
              presidentNom: responsables.presidentNom,
              presidentTelephone: responsables.presidentTelephone,
            }
          : undefined,
        aidsByType: aidsByType.map((item) => ({
          label: typeLabels[item.type],
          count: item.count,
          total: item.total,
        })),
        contributions: scoped.contributions.map((item) => ({
          date: item.date_cotisation,
          member: fullName({ nom: item.member_nom ?? "", prenoms: item.member_prenoms }),
          statut: contributionStatutLabels[contributionStatut(item)],
          montant: item.montant,
        })),
        aids: scoped.aids.map((aid) => ({
          date: aid.date_aide,
          echeance: aid.date_limite,
          beneficiaire: aid.beneficiaire,
          cas: typeLabels[aid.type],
          statut: aideStatutLabels[aideStatut(aid)],
          montant: aid.montant,
        })),
        locations: scoped.locations.map((item) => ({
          date: item.date_mouvement,
          bien: item.asset_designation ?? "Bien",
          locataire: item.member_id
            ? fullName({ nom: item.member_nom ?? "", prenoms: item.member_prenoms })
            : item.beneficiaire || "Externe",
          montant: item.montant_location,
        })),
      });
    } catch (cause) {
      console.error("Échec de la génération du PDF", cause);
      window.print();
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <>
      <PageHeader
        title="Rapports"
        description="Rapports mensuels et annuels de la mutualité"
        action={
          <>
            <Button onClick={() => void exportPdf()} disabled={pdfBusy}>
              <Download className="h-4 w-4" />
              {pdfBusy ? "Génération…" : "Télécharger PDF"}
            </Button>
            <Button variant="outline" onClick={exportCsv}>
              <Download className="h-4 w-4" />
              Exporter CSV
            </Button>
          </>
        }
      />

      <Card className="mb-6">
        <CardContent className="flex flex-wrap items-end gap-4 pt-5">
          <div className="flex gap-2">
            <Button variant={mode === "mois" ? "primary" : "outline"} size="sm" onClick={() => setMode("mois")}>
              Mensuel
            </Button>
            <Button variant={mode === "annee" ? "primary" : "outline"} size="sm" onClick={() => setMode("annee")}>
              Annuel
            </Button>
          </div>
          {mode === "mois" ? (
            <Field label="Mois" className="w-48">
              <Input type="month" value={period} onChange={(event) => setPeriod(event.target.value)} />
            </Field>
          ) : (
            <Field label="Année" className="w-40">
              <select
                value={year}
                onChange={(event) => setYear(Number(event.target.value))}
                className="h-11 w-full rounded-xl border border-input bg-card px-3 text-sm"
              >
                {years.map((value) => (
                  <option key={value} value={value}>{value}</option>
                ))}
              </select>
            </Field>
          )}
          <div className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="h-4 w-4" />
            <span className="font-semibold text-foreground">{title}</span>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Cotisations encaissées" value={formatMoney(totalContributions)} hint={`${paidContributions.length} versement(s)`} icon={ChartNoAxesCombined} />
        <StatCard label="Entrées" value={formatMoney(entries)} icon={Download} tone="success" />
        <StatCard label="Sorties" value={formatMoney(exits)} icon={FileText} tone="danger" />
        <StatCard label="Aides accordées" value={formatMoney(totalAids)} hint={`${scoped.aids.length} dossiers`} icon={ChartNoAxesCombined} tone="warning" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Évolution des cotisations</CardTitle>
            <CardDescription>{year} — montants mensuels</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-56 items-end gap-2">
              {monthly.map((item) => (
                <div key={item.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <div
                    className={cn(
                      "w-full max-w-9 rounded-t-md",
                      mode === "mois" && item.key === period ? "bg-primary" : "bg-primary/30",
                    )}
                    style={{ height: `${Math.max((item.total / maxMonthly) * 100, 3)}%` }}
                    title={`${item.key} : ${formatMoney(item.total)}`}
                  />
                  <span className="text-[10px] text-muted-foreground capitalize">{item.label}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Aides par cas</CardTitle>
            <CardDescription>Répartition sur la période</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {aidsByType.map((item) => (
              <div key={item.type} className="flex items-center justify-between rounded-xl bg-muted/60 p-3">
                <div className="flex items-center gap-2">
                  <Badge tone="primary">{typeLabels[item.type]}</Badge>
                  <span className="text-xs text-muted-foreground">{item.count} dossier(s)</span>
                </div>
                <span className="text-sm font-semibold tabular-nums">{formatMoney(item.total)}</span>
              </div>
            ))}
            <div className="flex items-center justify-between rounded-xl border border-border p-3 text-sm">
              <span className="text-muted-foreground">Solde de la période</span>
              <span className={cn("font-bold tabular-nums", entries - exits >= 0 ? "text-success" : "text-destructive")}>
                {formatMoney(entries - exits)}
              </span>
            </div>
            <p className="text-xs text-muted-foreground">{scoped.members.length} nouveau(x) membre(s) sur la période.</p>
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Détail des cotisations</CardTitle>
            <CardDescription>
              {paidContributions.length} versement(s) · {scoped.contributions.length} cotisation(s) créée(s)
            </CardDescription>
          </CardHeader>
          <CardContent>
            {scoped.contributions.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Aucune cotisation sur cette période.</p>
            ) : (
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-card text-xs text-muted-foreground uppercase">
                    <tr>
                      <th className="py-2">Paiement</th>
                      <th className="py-2">Membre</th>
                      <th className="py-2">Statut</th>
                      <th className="py-2 text-right">Montant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {scoped.contributions.map((item) => {
                      const statut = contributionStatut(item);
                      return (
                        <tr key={item.id}>
                          <td className="py-2 text-muted-foreground">{formatDate(item.date_cotisation)}</td>
                          <td className="py-2">{fullName({ nom: item.member_nom ?? "", prenoms: item.member_prenoms })}</td>
                          <td className="py-2">
                            <Badge tone={contributionTone(statut)}>{contributionStatutLabels[statut]}</Badge>
                          </td>
                          <td className="py-2 text-right font-semibold tabular-nums">{formatMoney(item.montant)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Détail des aides</CardTitle>
            <CardDescription>{scoped.aids.length} dossier(s)</CardDescription>
          </CardHeader>
          <CardContent>
            {scoped.aids.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Aucune aide sur cette période.</p>
            ) : (
              <div className="max-h-96 overflow-y-auto">
                <table className="w-full text-left text-sm">
                  <thead className="sticky top-0 bg-card text-xs text-muted-foreground uppercase">
                    <tr>
                      <th className="py-2">Date</th>
                      <th className="py-2">Échéance</th>
                      <th className="py-2">Bénéficiaire</th>
                      <th className="py-2">Cas</th>
                      <th className="py-2">Statut</th>
                      <th className="py-2 text-right">Montant</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {scoped.aids.map((aid) => (
                      <tr key={aid.id}>
                        <td className="py-2 text-muted-foreground">{formatDate(aid.date_aide)}</td>
                        <td className="py-2 text-muted-foreground">{formatDate(aid.date_limite)}</td>
                        <td className="py-2">{aid.beneficiaire}</td>
                        <td className="py-2"><Badge tone="primary">{typeLabels[aid.type]}</Badge></td>
                        <td className="py-2">
                          <Badge tone={aideTone(aideStatut(aid))}>{aideStatutLabels[aideStatut(aid)]}</Badge>
                        </td>
                        <td className="py-2 text-right font-semibold tabular-nums">{formatMoney(aid.montant)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
