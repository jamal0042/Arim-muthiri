import { createId, currentPeriod, lastDayOfMonth, shiftPeriod, toISODate } from "@/lib/utils";
import type { AideType, DbParams } from "@/lib/types";

type Batch = (statements: { sql: string; params?: DbParams }[]) => void;

const members = [
  { nom: "Mukendi", prenoms: "Aminata", telephone: "+243 81 000 00 01", adresse: "Gombe, Kinshasa" },
  { nom: "Kabeya", prenoms: "Moussa", telephone: "+243 82 000 00 02", adresse: "Limete, Kinshasa" },
  { nom: "Ilunga", prenoms: "Fatou", telephone: "+243 84 000 00 03", adresse: "Kintambo, Kinshasa" },
  { nom: "Mbuyi", prenoms: "Ibrahima", telephone: "+243 85 000 00 04", adresse: "Ngaliema, Kinshasa" },
  { nom: "Nzola", prenoms: "Kadiatou", telephone: "+243 89 000 00 05", adresse: "Matonge, Kinshasa" },
  { nom: "Kabila", prenoms: "Lamine", telephone: "+243 97 000 00 06", adresse: "Central, Kinshasa" },
];

export function seedDemoData(runBatch: Batch): void {
  const now = toISODate();
  const period = currentPeriod();
  const previous = shiftPeriod(period, -1);
  const statements: { sql: string; params?: DbParams }[] = [];
  const memberIds = members.map(() => createId());

  members.forEach((member, index) => {
    statements.push({
      sql: `INSERT INTO members (id, nom, prenoms, adresse, telephone, montant_adhesion, date_adhesion, actif, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      params: [memberIds[index], member.nom, member.prenoms, member.adresse, member.telephone, 5000, now, now],
    });
    statements.push({
      sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
            VALUES (?, 'entree', 'adhesion', ?, ?, ?, ?, '', ?)`,
      params: [createId(), 5000, now, `Adhésion de ${member.prenoms} ${member.nom}`, memberIds[index], now],
    });
  });

  for (const [periodKey, offset] of [
    [previous, -1],
    [period, 0],
  ] as const) {
    const dueDate = lastDayOfMonth(periodKey);
    const groupeId = createId();
    memberIds.forEach((memberId, index) => {
      const paidDate =
        offset === -1
          ? index === 4
            ? `${period}-02`
            : `${periodKey}-28`
          : index < 4
            ? now
            : "";
      const statut = !paidDate ? "en_attente" : paidDate > dueDate ? "en_retard" : "payee";
      const contributionId = createId();
      statements.push({
        sql: `INSERT INTO contributions (id, member_id, groupe_id, montant, date_cotisation, date_limite, periode, statut, note, created_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, '', ?)`,
        params: [contributionId, memberId, groupeId, 2000, paidDate, dueDate, periodKey, statut, now],
      });
      if (paidDate) {
        statements.push({
          sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
                VALUES (?, 'entree', 'cotisation', ?, ?, ?, ?, ?, ?)`,
          params: [createId(), 2000, paidDate, `Cotisation ${periodKey}`, memberId, contributionId, now],
        });
      }
    });
  }

  const aids: { type: AideType; member: number; montant: number; statut: string; description: string }[] = [
    { type: "dote", member: 0, montant: 50000, statut: "verse", description: "Dot pour le mariage de la fille de la membre" },
    { type: "mariage", member: 1, montant: 30000, statut: "en_cours", description: "Participation aux frais de cérémonie" },
    { type: "deuil", member: 2, montant: 20000, statut: "verse", description: "Soutien à la famille en deuil" },
  ];
  const aideDeadline = lastDayOfMonth(period);

  aids.forEach((aid) => {
    const id = createId();
    const paymentDate = aid.statut === "verse" ? now : "";
    statements.push({
      sql: `INSERT INTO aids (id, type, member_id, beneficiaire, montant, date_aide, date_limite, date_versement, description, statut, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [
        id,
        aid.type,
        memberIds[aid.member],
        `${members[aid.member].prenoms} ${members[aid.member].nom}`,
        aid.montant,
        now,
        aideDeadline,
        paymentDate,
        aid.description,
        aid.statut,
        now,
      ],
    });
    if (paymentDate) {
      statements.push({
        sql: `INSERT INTO transactions (id, type, categorie, montant, date_operation, description, member_id, reference_id, created_at)
              VALUES (?, 'sortie', 'aide', ?, ?, ?, ?, ?, ?)`,
        params: [createId(), aid.montant, now, `Aide ${aid.type}`, memberIds[aid.member], id, now],
      });
    }
  });

  const assets = [
    { designation: "Tentes de réception", categorie: "équipement", quantite: 4, valeur: 150000, location: 15000, etat: "bon", lieu: "Réserve principale" },
    { designation: "Chaises pliantes", categorie: "mobilier", quantite: 60, valeur: 5000, location: 2500, etat: "bon", lieu: "Réserve principale" },
    { designation: "Casseroles et ustensiles", categorie: "cuisine", quantite: 12, valeur: 12000, location: 5000, etat: "usé", lieu: "Local cuisine" },
  ];

  const demoBorrower = memberIds[3];
  const demoBorrowerName = `${members[3].prenoms} ${members[3].nom}`;

  assets.forEach((asset) => {
    const id = createId();
    statements.push({
      sql: `INSERT INTO assets (id, designation, categorie, quantite, valeur_unitaire, etat, date_acquisition, localisation, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      params: [id, asset.designation, asset.categorie, asset.quantite, asset.valeur, asset.etat, now, asset.lieu, now],
    });
    statements.push({
      sql: `INSERT INTO asset_movements (id, asset_id, member_id, type, date_mouvement, date_retour_prevue, beneficiaire, montant_location, exonere, etat_retour, motif, created_at)
            VALUES (?, ?, ?, 'sortie', ?, ?, ?, ?, 0, '', ?, ?)`,
      params: [
        createId(),
        id,
        demoBorrower,
        now,
        `${period}-28`,
        demoBorrowerName,
        asset.location,
        "Cérémonie communautaire",
        now,
      ],
    });
  });

  runBatch(statements);
}
