export const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  nom TEXT NOT NULL,
  prenoms TEXT NOT NULL DEFAULT '',
  adresse TEXT NOT NULL DEFAULT '',
  telephone TEXT NOT NULL DEFAULT '',
  montant_adhesion REAL NOT NULL DEFAULT 0,
  avance REAL NOT NULL DEFAULT 0,
  date_adhesion TEXT NOT NULL,
  actif INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS contributions (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  groupe_id TEXT NOT NULL DEFAULT '',
  montant REAL NOT NULL,
  date_cotisation TEXT NOT NULL DEFAULT '',
  date_limite TEXT NOT NULL,
  periode TEXT NOT NULL,
  statut TEXT NOT NULL DEFAULT 'en_attente',
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS transactions (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('entree', 'sortie')),
  categorie TEXT NOT NULL,
  montant REAL NOT NULL,
  date_operation TEXT NOT NULL,
  description TEXT NOT NULL,
  member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  reference_id TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS assets (
  id TEXT PRIMARY KEY,
  designation TEXT NOT NULL,
  categorie TEXT NOT NULL DEFAULT 'autre',
  quantite INTEGER NOT NULL DEFAULT 1,
  valeur_unitaire REAL NOT NULL DEFAULT 0,
  etat TEXT NOT NULL DEFAULT 'bon',
  date_acquisition TEXT NOT NULL,
  localisation TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS asset_movements (
  id TEXT PRIMARY KEY,
  asset_id TEXT NOT NULL REFERENCES assets(id) ON DELETE CASCADE,
  member_id TEXT REFERENCES members(id) ON DELETE SET NULL,
  type TEXT NOT NULL CHECK (type IN ('sortie', 'retour')),
  date_mouvement TEXT NOT NULL,
  date_retour_prevue TEXT NOT NULL DEFAULT '',
  beneficiaire TEXT NOT NULL DEFAULT '',
  montant_location REAL NOT NULL DEFAULT 0,
  exonere INTEGER NOT NULL DEFAULT 0,
  etat_retour TEXT NOT NULL DEFAULT '',
  motif TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS aids (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL CHECK (type IN ('dote', 'mariage', 'deuil')),
  member_id TEXT NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  beneficiaire TEXT NOT NULL,
  montant REAL NOT NULL DEFAULT 0,
  date_aide TEXT NOT NULL,
  date_limite TEXT NOT NULL DEFAULT '',
  date_versement TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  statut TEXT NOT NULL DEFAULT 'en_cours',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_contributions_periode ON contributions(periode);
CREATE INDEX IF NOT EXISTS idx_contributions_member ON contributions(member_id);
CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date_operation);
CREATE INDEX IF NOT EXISTS idx_aids_date ON aids(date_aide);
CREATE INDEX IF NOT EXISTS idx_aids_member ON aids(member_id);
CREATE INDEX IF NOT EXISTS idx_movements_asset ON asset_movements(asset_id);

INSERT OR IGNORE INTO settings (key, value) VALUES ('schema_version', '5');
`;
