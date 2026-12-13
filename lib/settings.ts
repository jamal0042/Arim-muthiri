export const RESPONSABLES_KEYS = {
  secretaireNom: "responsable_secretaire_nom",
  secretaireTelephone: "responsable_secretaire_telephone",
  presidentNom: "responsable_president_nom",
  presidentTelephone: "responsable_president_telephone",
} as const;

export type Responsables = {
  secretaireNom: string;
  secretaireTelephone: string;
  presidentNom: string;
  presidentTelephone: string;
};

export const EMPTY_RESPONSABLES: Responsables = {
  secretaireNom: "",
  secretaireTelephone: "",
  presidentNom: "",
  presidentTelephone: "",
};

export function responsablesFromSettings(settings: Record<string, string>): Responsables {
  return {
    secretaireNom: settings[RESPONSABLES_KEYS.secretaireNom] ?? "",
    secretaireTelephone: settings[RESPONSABLES_KEYS.secretaireTelephone] ?? "",
    presidentNom: settings[RESPONSABLES_KEYS.presidentNom] ?? "",
    presidentTelephone: settings[RESPONSABLES_KEYS.presidentTelephone] ?? "",
  };
}

export function hasResponsables(responsables: Responsables): boolean {
  return Boolean(
    responsables.secretaireNom ||
      responsables.secretaireTelephone ||
      responsables.presidentNom ||
      responsables.presidentTelephone,
  );
}
