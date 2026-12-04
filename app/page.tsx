"use client";

import { ArrowDownLeft, ArrowRight, ArrowUpRight, CircleDollarSign, HeartHandshake, UsersRound, Wallet } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAccountBalance, useAids, useContributions, useMembers, useTransactions } from "@/lib/db/hooks";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/ui/empty-state";
import { PageHeader } from "@/components/ui/page-header";
import { StatCard } from "@/components/ui/stat-card";
import { cn, currentPeriod, formatDate, formatMoney, monthName, shiftPeriod } from "@/lib/utils";
import { aideStatut, isAidPaid } from "@/lib/aids";
import { contributionStatut, isContributionPaid } from "@/lib/contributions";
import type { AideType } from "@/lib/types";

const aidLabels: Record<AideType, string> = {
  dote: "Dot",
  mariage: "Mariage",
  deuil: "Deuil",
};

export default function DashboardPage() {
  const members = useMembers();
  const contributions = useContributions();
  const transactions = useTransactions();
  const aids = useAids();
  const balance = useAccountBalance();
  const router = useRouter();
  const period = currentPeriod();

  const activeMembers = members.filter((member) => member.actif === 1);
  const paidContributions = contributions.filter(isContributionPaid);
  const monthlyContributions = paidContributions
    .filter((item) => item.periode === period)
    .reduce((sum, item) => sum + item.montant, 0);
  const lateContributions = contributions.filter(
    (item) => item.periode === period && contributionStatut(item) === "en_retard",
  );
  const ongoingAids = aids.filter((aid) => !isAidPaid(aid) && aid.statut !== "cloture");
  const lateAids = ongoingAids.filter((aid) => aideStatut(aid) === "en_retard");

  const months = Array.from({ length: 6 }, (_, index) => {
    const key = shiftPeriod(period, index - 5);
    return {
      key,
      label: monthName(Number(key.slice(5, 7)) - 1).slice(0, 3),
      total: paidContributions
        .filter((item) => item.periode === key)
        .reduce((sum, item) => sum + item.montant, 0),
    };
  });
  const maxMonth = Math.max(...months.map((month) => month.total), 1);

  return (
    <>
      <PageHeader title="Tableau de bord" description="Vue d'ensemble de la vie d'ARIM" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Membres actifs"
          value={String(activeMembers.length)}
          hint={`${members.length} membres enregistrés`}
          icon={UsersRound}
        />
        <StatCard
          label="Cotisations du mois"
          value={formatMoney(monthlyContributions)}
          hint={`${contributions.filter((item) => item.periode === period && isContributionPaid(item)).length} versement(s)`}
          icon={CircleDollarSign}
          tone="info"
        />
        <StatCard
          label="Solde de la caisse"
          value={formatMoney(balance)}
          hint="Entrées moins sorties enregistrées"
          icon={Wallet}
          tone="success"
        />
        <StatCard
          label="Aides en cours"
          value={String(ongoingAids.length)}
          hint={`${lateAids.length} aide(s) en retard · ${lateContributions.length} cotisation(s) en retard`}
          icon={HeartHandshake}
          tone="warning"
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-5">
        <Card className="lg:col-span-3">
          <CardHeader>
            <CardTitle>Évolution des cotisations</CardTitle>
            <CardDescription>Six derniers mois</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex h-56 items-end gap-3">
              {months.map((month) => (
                <div key={month.key} className="flex h-full flex-1 flex-col items-center justify-end gap-2">
                  <span className="text-[10px] font-semibold tabular-nums text-muted-foreground">
                    {month.total > 0 ? `${Math.round(month.total / 1000)}k` : "—"}
                  </span>
                  <div
                    className={cn(
                      "w-full max-w-12 rounded-t-lg transition-all",
                      month.key === period ? "bg-primary" : "bg-primary/25",
                    )}
                    style={{ height: `${Math.max((month.total / maxMonth) * 100, 4)}%` }}
                    title={`${month.key} : ${formatMoney(month.total)}`}
                  />
                  <span className="text-[11px] font-medium text-muted-foreground capitalize">{month.label}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Derniers mouvements</CardTitle>
              <CardDescription>Flux de circulation récents</CardDescription>
            </div>
            <Link href="/mouvements" className="text-xs font-semibold text-primary hover:underline">
              Tout voir
            </Link>
          </CardHeader>
          <CardContent>
            {transactions.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucun mouvement enregistré.</p>
            ) : (
              <ul className="divide-y divide-border">
                {transactions.slice(0, 5).map((transaction) => (
                  <li key={transaction.id} className="flex items-center gap-3 py-3">
                    <div
                      className={cn(
                        "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
                        transaction.type === "entree"
                          ? "bg-success/10 text-success"
                          : "bg-destructive/10 text-destructive",
                      )}
                    >
                      {transaction.type === "entree" ? (
                        <ArrowDownLeft className="h-4 w-4" />
                      ) : (
                        <ArrowUpRight className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{transaction.description}</p>
                      <p className="text-xs text-muted-foreground">{formatDate(transaction.date_operation)}</p>
                    </div>
                    <span
                      className={cn(
                        "text-sm font-semibold tabular-nums",
                        transaction.type === "entree" ? "text-success" : "text-destructive",
                      )}
                    >
                      {transaction.type === "entree" ? "+" : "−"}
                      {formatMoney(transaction.montant)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <div>
              <CardTitle>Aides en cours</CardTitle>
              <CardDescription>Dot, mariage et deuil</CardDescription>
            </div>
            <Link href="/aides" className="text-xs font-semibold text-primary hover:underline">
              Gérer
            </Link>
          </CardHeader>
          <CardContent>
            {ongoingAids.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Aucune aide en cours.</p>
            ) : (
              <ul className="space-y-3">
                {ongoingAids.slice(0, 4).map((aid) => (
                  <li key={aid.id} className="flex items-center gap-3 rounded-xl bg-muted/60 p-3">
                    <Badge tone="primary">{aidLabels[aid.type]}</Badge>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{aid.beneficiaire}</p>
                      <p className="text-xs text-muted-foreground">Échéance {formatDate(aid.date_limite)}</p>
                    </div>
                    <span className="text-sm font-semibold tabular-nums">{formatMoney(aid.montant)}</span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {members.length === 0 ? (
          <EmptyState
            icon={UsersRound}
            title="Bienvenue dans votre mutualité"
            description="Commencez par enregistrer les membres, puis saisissez les cotisations et les aides. Toutes les données restent sur votre appareil."
            actionLabel="Enregistrer un membre"
            onAction={() => router.push("/membres")}
          />
        ) : (
          <Card>
            <CardHeader>
              <CardTitle>Accès rapides</CardTitle>
              <CardDescription>Les actions les plus utilisées</CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3 sm:grid-cols-2">
              {[
                { href: "/membres", label: "Liste des membres", icon: UsersRound },
                { href: "/cotisations", label: "Gérer les cotisations", icon: CircleDollarSign },
                { href: "/aides", label: "Déclarer une aide", icon: HeartHandshake },
                { href: "/rapports", label: "Rapport mensuel", icon: ArrowRight },
              ].map(({ href, label, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  className="flex items-center gap-3 rounded-xl border border-border p-4 text-sm font-semibold transition-colors hover:bg-muted"
                >
                  <Icon className="h-5 w-5 text-primary" />
                  {label}
                </Link>
              ))}
            </CardContent>
          </Card>
        )}
      </div>
    </>
  );
}
