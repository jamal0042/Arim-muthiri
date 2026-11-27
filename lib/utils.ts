import { CURRENCY } from "@/lib/types";

const numberFormatter = new Intl.NumberFormat("fr-CD", { maximumFractionDigits: 0 });

const monthNames = [
  "janvier",
  "février",
  "mars",
  "avril",
  "mai",
  "juin",
  "juillet",
  "août",
  "septembre",
  "octobre",
  "novembre",
  "décembre",
];

export function cn(...classes: (string | false | null | undefined)[]): string {
  return classes.filter(Boolean).join(" ");
}

export function monthName(monthIndex: number): string {
  return monthNames[monthIndex] ?? "";
}

export function toISODate(date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function currentPeriod(): string {
  return toISODate().slice(0, 7);
}

export function currentYear(): number {
  return new Date().getFullYear();
}

export function lastDayOfMonth(period: string): string {
  const [year, month] = period.split("-").map(Number);
  const last = new Date(year, month, 0).getDate();
  return `${period}-${String(last).padStart(2, "0")}`;
}

export function shiftPeriod(period: string, offset: number): string {
  const [year, month] = period.split("-").map(Number);
  const date = new Date(year, month - 1 + offset, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

export function formatPeriod(period: string): string {
  const [year, month] = period.split("-").map(Number);
  return `${monthName(month - 1)} ${year}`;
}

export function formatDate(value: string | null | undefined, withYear = true): string {
  if (!value) return "—";
  const date = new Date(`${value.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat("fr-CD", {
    day: "2-digit",
    month: "short",
    ...(withYear ? { year: "numeric" as const } : {}),
  }).format(date);
}

export function formatMoney(value: number | null | undefined): string {
  return `${numberFormatter.format(value ?? 0)} ${CURRENCY}`;
}

export function formatCongolesePhone(value: string): string | null {
  const digits = value.replace(/\D/g, "");
  let national = digits;
  if (national.startsWith("00243")) national = national.slice(5);
  else if (national.startsWith("243")) national = national.slice(3);
  else if (national.startsWith("0")) national = national.slice(1);
  if (!/^[89]\d{8}$/.test(national)) return null;
  return `+243 ${national.slice(0, 2)} ${national.slice(2, 5)} ${national.slice(5, 7)} ${national.slice(7)}`;
}

export function createId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function initials(nom: string, prenoms?: string): string {
  const first = (prenoms ?? "").trim().charAt(0);
  const last = nom.trim().charAt(0);
  return `${first}${last}`.toUpperCase() || "??";
}

export function fullName(member?: { nom?: string; prenoms?: string } | null): string {
  if (!member) return "Membre inconnu";
  return `${member.prenoms ?? ""} ${member.nom ?? ""}`.trim() || "Membre inconnu";
}

export function escapeCsv(value: string | number | null | undefined): string {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
}

export function downloadText(filename: string, content: string, type = "text/csv;charset=utf-8"): void {
  const blob = new Blob(["\uFEFF", content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
