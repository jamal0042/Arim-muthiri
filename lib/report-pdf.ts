import { CURRENCY } from "@/lib/types";

export type ReportPdfSummary = { label: string; value: string };

export type ReportPdfSignatures = {
  secretaireNom?: string;
  secretaireTelephone?: string;
  presidentNom?: string;
  presidentTelephone?: string;
};

export type ReportPdfData = {
  reportTitle: string;
  periodLabel: string;
  generatedAt: string;
  summary: ReportPdfSummary[];
  signatures?: ReportPdfSignatures;
  aidsByType: { label: string; count: number; total: number }[];
  contributions: { date: string; member: string; statut: string; montant: number }[];
  aids: { date: string; echeance: string; beneficiaire: string; cas: string; statut: string; montant: number }[];
  locations: { date: string; bien: string; locataire: string; montant: number }[];
};

const PRIMARY: [number, number, number] = [10, 56, 106];
const BORDER: [number, number, number] = [216, 226, 240];

function formatMoneyPdf(value: number): string {
  return `${new Intl.NumberFormat("fr-CD", { maximumFractionDigits: 0 }).format(value)} ${CURRENCY}`;
}

async function loadLogo(): Promise<{ dataUrl: string; width: number; height: number } | null> {
  try {
    const response = await fetch("/icons/logo.png");
    if (!response.ok) return null;
    const blob = await response.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
    const image = await new Promise<HTMLImageElement>((resolve, reject) => {
      const element = new Image();
      element.onload = () => resolve(element);
      element.onerror = () => reject(new Error("logo"));
      element.src = dataUrl;
    });
    return { dataUrl, width: image.width, height: image.height };
  } catch {
    return null;
  }
}

function lastTableY(doc: unknown, fallback: number): number {
  const value = (doc as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY;
  return typeof value === "number" ? value : fallback;
}

function slugify(value: string): string {
  return (
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .toLowerCase() || "rapport"
  );
}

export async function downloadReportPdf(data: ReportPdfData): Promise<void> {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const logo = await loadLogo();
  const doc = new jsPDF({ unit: "mm", format: "a4", orientation: "portrait" });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const bottom = pageHeight - 20;

  const headerH = 30;
  doc.setFillColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.rect(0, 0, pageWidth, headerH, "F");

  let brandX = margin;
  if (logo) {
    const boxH = 16;
    let drawH = boxH;
    let drawW = (logo.width / logo.height) * boxH;
    const maxW = 40;
    if (drawW > maxW) {
      drawW = maxW;
      drawH = (logo.height / logo.width) * maxW;
    }
    doc.addImage(logo.dataUrl, "PNG", margin, (headerH - drawH) / 2, drawW, drawH, undefined, "FAST");
    brandX = margin + drawW + 6;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text("ARIM - Groupe", brandX, 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  doc.text("Mutualité - Gestion communautaire", brandX, 20);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(13);
  doc.text(data.reportTitle, pageWidth - margin, 13, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(data.periodLabel, pageWidth - margin, 19, { align: "right" });
  doc.text(`Généré le ${data.generatedAt}`, pageWidth - margin, 24.5, { align: "right" });

  let y = headerH + 10;
  doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.text("Synthèse de la période", margin, y);
  y += 4;

  const cols = 3;
  const gap = 3;
  const boxW = (contentWidth - gap * (cols - 1)) / cols;
  const boxH = 16;
  data.summary.forEach((item, index) => {
    const col = index % cols;
    const row = Math.floor(index / cols);
    const x = margin + col * (boxW + gap);
    const boxY = y + row * (boxH + gap);
    doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
    doc.setFillColor(248, 250, 253);
    doc.roundedRect(x, boxY, boxW, boxH, 2, 2, "FD");
    doc.setTextColor(90, 110, 140);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.text(item.label.toUpperCase(), x + 3, boxY + 5);
    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(item.value, x + 3, boxY + 12);
  });
  y += Math.ceil(data.summary.length / cols) * (boxH + gap) + 4;

  const section = (title: string, needed = 16): number => {
    if (y + needed > bottom) {
      doc.addPage();
      y = margin;
    }
    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.text(title, margin, y);
    return y + 3;
  };

  const empty = (message: string): void => {
    doc.setFont("helvetica", "italic");
    doc.setFontSize(9);
    doc.setTextColor(120, 130, 150);
    doc.text(message, margin, y + 4);
    y += 10;
  };

  const base = {
    theme: "grid" as const,
    margin: { left: margin, right: margin, top: margin, bottom: 20 },
    styles: {
      font: "helvetica",
      fontSize: 8,
      cellPadding: 2,
      textColor: [40, 55, 80] as [number, number, number],
      lineColor: BORDER,
      lineWidth: 0.1,
    },
    headStyles: {
      fillColor: PRIMARY,
      textColor: [255, 255, 255] as [number, number, number],
      fontStyle: "bold" as const,
      fontSize: 8,
    },
    alternateRowStyles: { fillColor: [246, 249, 253] as [number, number, number] },
  };

  y = section("Répartition des aides");
  autoTable(doc, {
    ...base,
    startY: y,
    head: [["Cas", "Dossiers", "Montant"]],
    body: data.aidsByType.map((item) => [item.label, String(item.count), formatMoneyPdf(item.total)]),
    columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
  });
  y = lastTableY(doc, y) + 8;

  y = section("Détail des cotisations");
  if (data.contributions.length === 0) {
    empty("Aucune cotisation sur cette période.");
  } else {
    autoTable(doc, {
      ...base,
      startY: y,
      head: [["Paiement", "Membre", "Statut", "Montant"]],
      body: data.contributions.map((item) => [item.date || "-", item.member, item.statut, formatMoneyPdf(item.montant)]),
      columnStyles: { 3: { halign: "right" } },
    });
    y = lastTableY(doc, y) + 8;
  }

  if (data.locations.length > 0) {
    y = section("Locations de biens encaissées");
    autoTable(doc, {
      ...base,
      startY: y,
      head: [["Date", "Bien", "Locataire", "Montant"]],
      body: data.locations.map((item) => [item.date || "-", item.bien, item.locataire, formatMoneyPdf(item.montant)]),
      columnStyles: { 3: { halign: "right" } },
    });
    y = lastTableY(doc, y) + 8;
  }

  y = section("Détail des aides");
  if (data.aids.length === 0) {
    empty("Aucune aide sur cette période.");
  } else {
    autoTable(doc, {
      ...base,
      startY: y,
      head: [["Date", "Échéance", "Bénéficiaire", "Cas", "Statut", "Montant"]],
      body: data.aids.map((item) => [
        item.date || "-",
        item.echeance || "-",
        item.beneficiaire,
        item.cas,
        item.statut,
        formatMoneyPdf(item.montant),
      ]),
      columnStyles: { 5: { halign: "right" } },
    });
  }

  const signatures = data.signatures;
  const hasSecretaire = Boolean(signatures?.secretaireNom || signatures?.secretaireTelephone);
  const hasPresident = Boolean(signatures?.presidentNom || signatures?.presidentTelephone);
  if (signatures && (hasSecretaire || hasPresident)) {
    if (y + 34 > bottom) {
      doc.addPage();
      y = margin;
    }
    y += 6;
    const halfWidth = contentWidth / 2;
    const leftX = margin + 6;
    const rightX = margin + halfWidth + 6;

    doc.setTextColor(PRIMARY[0], PRIMARY[1], PRIMARY[2]);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9.5);
    if (hasSecretaire) doc.text("La Secrétaire", leftX, y);
    if (hasPresident) doc.text("Le Président", rightX, y);

    const lineY = y + 14;
    doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
    if (hasSecretaire) {
      doc.line(leftX, lineY, leftX + 62, lineY);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(40, 55, 80);
      doc.text(signatures.secretaireNom || "—", leftX, lineY + 5);
      if (signatures.secretaireTelephone) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(120, 130, 150);
        doc.text(`Tél. ${signatures.secretaireTelephone}`, leftX, lineY + 10);
      }
    }
    if (hasPresident) {
      doc.line(rightX, lineY, rightX + 62, lineY);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.setTextColor(40, 55, 80);
      doc.text(signatures.presidentNom || "—", rightX, lineY + 5);
      if (signatures.presidentTelephone) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8);
        doc.setTextColor(120, 130, 150);
        doc.text(`Tél. ${signatures.presidentTelephone}`, rightX, lineY + 10);
      }
    }
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(BORDER[0], BORDER[1], BORDER[2]);
    doc.line(margin, pageHeight - 14, pageWidth - margin, pageHeight - 14);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(120, 130, 150);
    doc.text("ARIM - Groupe - Rapport généré automatiquement", margin, pageHeight - 9);
    doc.text(`Page ${page} / ${pageCount}`, pageWidth - margin, pageHeight - 9, { align: "right" });
  }

  doc.save(`${slugify(data.reportTitle)}.pdf`);
}
