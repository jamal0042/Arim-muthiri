"use client";

import {
  ArrowLeftRight,
  ChartNoAxesCombined,
  HeartHandshake,
  LayoutDashboard,
  Menu,
  PackageOpen,
  ReceiptText,
  Settings2,
  UsersRound,
  X,
  type LucideIcon,
} from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import { useDatabase } from "@/components/providers/database-provider";
import { ThemeSwitcher } from "@/components/layout/theme-switcher";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type NavItem = { href: string; label: string; icon: LucideIcon };

const navItems: NavItem[] = [
  { href: "/", label: "Tableau de bord", icon: LayoutDashboard },
  { href: "/membres", label: "Membres", icon: UsersRound },
  { href: "/cotisations", label: "Cotisations", icon: ReceiptText },
  { href: "/mouvements", label: "Mouvements", icon: ArrowLeftRight },
  { href: "/biens", label: "Biens de la mutualité", icon: PackageOpen },
  { href: "/aides", label: "Aides (dot, mariage, deuil)", icon: HeartHandshake },
  { href: "/rapports", label: "Rapports", icon: ChartNoAxesCombined },
  { href: "/parametres", label: "Paramètres", icon: Settings2 },
];

const bottomItems = [navItems[0], navItems[1], navItems[2], navItems[5], navItems[6]];

function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-3" aria-label="Accueil Mutualité">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-sm">
        <Image src="/icons/logo.png" alt="" width={36} height={36} className="h-9 w-9 object-contain" />
      </span>
      <span className="min-w-0">
        <span className="block truncate text-sm font-bold tracking-tight">Mutualité</span>
        {!compact ? (
          <span className="block truncate text-[11px] text-muted-foreground">Gestion solidaire</span>
        ) : null}
      </span>
    </Link>
  );
}

function NavList({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1" aria-label="Navigation principale">
      {navItems.map(({ href, label, icon: Icon }) => {
        const active = pathname === href;
        return (
          <Link
            key={href}
            href={href}
            onClick={onNavigate}
            aria-current={active ? "page" : undefined}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition-colors",
              active
                ? "bg-primary/10 text-primary"
                : "text-muted-foreground hover:bg-muted hover:text-foreground",
            )}
          >
            <Icon className="h-[18px] w-[18px] shrink-0" />
            <span className="truncate">{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { ready, error } = useDatabase();

  if (!ready || error) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background px-6 text-center">
        <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl bg-white shadow-sm">
          <Image src="/icons/logo.png" alt="" width={48} height={48} className="h-12 w-12 object-contain" />
        </div>
        {error ? (
          <>
            <h1 className="text-lg font-semibold">Base de données indisponible</h1>
            <p className="max-w-md text-sm text-muted-foreground">{error}</p>
            <Button onClick={() => window.location.reload()}>Réessayer</Button>
          </>
        ) : (
          <>
            <div className="h-5 w-5 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-sm text-muted-foreground">Ouverture de la base SQLite…</p>
          </>
        )}
      </div>
    );
  }

  return (
    <div className="min-h-dvh bg-background text-foreground">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-border bg-card px-4 py-6 lg:flex">
        <div className="px-2">
          <Brand />
        </div>
        <div className="no-scrollbar mt-8 flex-1 overflow-y-auto">
          <NavList />
        </div>
        <div className="mt-4 space-y-3 border-t border-border pt-4">
          <p className="px-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
            Apparence
          </p>
          <ThemeSwitcher />
        </div>
      </aside>

      <div className="lg:pl-64">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/90 px-4 backdrop-blur lg:hidden">
          <Button
            variant="ghost"
            size="icon"
            aria-label="Ouvrir le menu"
            onClick={() => setDrawerOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <Brand compact />
          <div className="ml-auto">
            <ThemeSwitcher compact />
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 pt-6 pb-28 sm:px-6 lg:px-8 lg:pb-12">{children}</main>
      </div>

      {drawerOpen ? (
        <div className="fixed inset-0 z-50 lg:hidden">
          <button
            type="button"
            aria-label="Fermer le menu"
            className="absolute inset-0 bg-foreground/60 backdrop-blur-sm"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="animate-slide-up absolute inset-y-0 left-0 flex w-[min(20rem,85vw)] flex-col border-r border-border bg-card p-5 shadow-2xl">
            <div className="mb-6 flex items-center justify-between">
              <Brand />
              <Button variant="ghost" size="icon" aria-label="Fermer" onClick={() => setDrawerOpen(false)}>
                <X className="h-5 w-5" />
              </Button>
            </div>
            <div className="no-scrollbar flex-1 overflow-y-auto">
              <NavList onNavigate={() => setDrawerOpen(false)} />
            </div>
            <div className="mt-4 border-t border-border pt-4">
              <ThemeSwitcher />
            </div>
          </aside>
        </div>
      ) : null}

      <nav
        className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
        aria-label="Navigation rapide"
      >
        <div className="mx-auto grid max-w-lg grid-cols-5">
          {bottomItems.map(({ href, label, icon: Icon }) => {
            const active = pathname === href;
            return (
              <Link
                key={href}
                href={href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "flex min-h-16 flex-col items-center justify-center gap-1 px-1 py-2 text-[10px] font-semibold",
                  active ? "text-primary" : "text-muted-foreground",
                )}
              >
                <Icon className="h-5 w-5" />
                <span className="truncate">{label.split(" (")[0]}</span>
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
