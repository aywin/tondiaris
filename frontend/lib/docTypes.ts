export interface DocTypeConfig {
  label: string;
  color: string;
  coverTitle: string;
  coverFields: { key: string; label: string }[];
}

export const DOC_TYPE_CONFIGS: Record<string, DocTypeConfig> = {
  rapport_de_stage: {
    label: "Rapport de stage",
    color: "#166534",
    coverTitle: "RAPPORT DE STAGE",
    coverFields: [
      { key: "etudiant",           label: "Réalisé par" },
      { key: "entreprise",         label: "Entreprise d'accueil" },
      { key: "lieu",               label: "Lieu" },
      { key: "periode",            label: "Période de stage" },
      { key: "maitre_stage",       label: "Maître de stage" },
      { key: "tuteur_pedagogique", label: "Tuteur pédagogique" },
    ],
  },
  rapport_pfe: {
    label: "Rapport PFE",
    color: "#4338CA",
    coverTitle: "RAPPORT DE FIN D'ÉTUDES",
    coverFields: [
      { key: "etudiant",              label: "Réalisé par" },
      { key: "etablissement",         label: "Établissement" },
      { key: "filiere",               label: "Filière" },
      { key: "encadrant_pedagogique", label: "Encadrant pédagogique" },
      { key: "encadrant_entreprise",  label: "Encadrant entreprise" },
      { key: "annee_academique",      label: "Année académique" },
    ],
  },
  memoire: {
    label: "Mémoire",
    color: "#B45309",
    coverTitle: "MÉMOIRE",
    coverFields: [
      { key: "etudiant",          label: "Réalisé par" },
      { key: "etablissement",     label: "Établissement" },
      { key: "filiere",           label: "Filière" },
      { key: "directeur_memoire", label: "Directeur de mémoire" },
      { key: "annee_academique",  label: "Année académique" },
    ],
  },
  soutenance: {
    label: "Soutenance",
    color: "#7C3AED",
    coverTitle: "PLAN DE SOUTENANCE",
    coverFields: [
      { key: "etudiant",        label: "Présenté par" },
      { key: "etablissement",   label: "Établissement" },
      { key: "filiere",         label: "Filière" },
      { key: "date_soutenance", label: "Date de soutenance" },
      { key: "jury",            label: "Jury" },
    ],
  },
  business_plan: {
    label: "Business Plan",
    color: "#0F4C81",
    coverTitle: "BUSINESS PLAN",
    coverFields: [
      { key: "auteur",     label: "Rédigé par" },
      { key: "entreprise", label: "Entreprise / Projet" },
      { key: "secteur",    label: "Secteur d'activité" },
      { key: "date",       label: "Date" },
    ],
  },
};

export function getDocConfig(tool: string): DocTypeConfig {
  return DOC_TYPE_CONFIGS[tool] ?? DOC_TYPE_CONFIGS["rapport_de_stage"];
}

/** "rapport_pfe" → "rapport-pfe" */
export function toolToSlug(tool: string): string {
  return tool.replace(/_/g, "-");
}
