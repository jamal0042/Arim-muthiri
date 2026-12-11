export const CURRENCY = "FC";

export type Member = {
  id: string;
  nom: string;
  prenoms: string;
  adresse: string;
  telephone: string;
  montant_adhesion: number;
  avance: number;
  date_adhesion: string;
  actif: number;
  created_at: string;
};

export type ContributionStatut = "en_attente" | "payee" | "en_retard";

export type Contribution = {
  id: string;
  member_id: string;
  groupe_id: string;
  montant: number;
  date_cotisation: string;
  date_limite: string;
  periode: string;
  statut: ContributionStatut;
  note: string;
  created_at: string;
  member_nom?: string;
  member_prenoms?: string;
};

export type Transaction = {
  id: string;
  type: "entree" | "sortie";
  categorie: string;
  montant: number;
  date_operation: string;
  description: string;
  member_id: string;
  reference_id: string;
  created_at: string;
  member_nom?: string;
  member_prenoms?: string;
};

export type Asset = {
  id: string;
  designation: string;
  categorie: string;
  quantite: number;
  valeur_unitaire: number;
  etat: string;
  date_acquisition: string;
  localisation: string;
  created_at: string;
  en_circulation?: number;
  emprunte?: number;
  disponible?: number;
};

export type AssetMovement = {
  id: string;
  asset_id: string;
  member_id: string | null;
  type: "sortie" | "retour";
  date_mouvement: string;
  date_retour_prevue: string;
  beneficiaire: string;
  montant_location: number;
  exonere: number;
  etat_retour: string;
  motif: string;
  created_at: string;
  asset_designation?: string;
  member_nom?: string;
  member_prenoms?: string;
};

export type AideType = "dote" | "mariage" | "deuil";
export type AideStatut = "en_cours" | "verse" | "en_retard" | "cloture";

export type Aid = {
  id: string;
  type: AideType;
  member_id: string;
  beneficiaire: string;
  montant: number;
  date_aide: string;
  date_limite: string;
  date_versement: string;
  description: string;
  statut: AideStatut;
  created_at: string;
  member_nom?: string;
  member_prenoms?: string;
};

export type DbParams = (string | number | null)[];
