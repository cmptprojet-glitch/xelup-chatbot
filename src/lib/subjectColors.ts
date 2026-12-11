export interface ColorPreset {
  hex: string;
  label: string;
}

export const SUBJECT_COLOR_PRESETS: ColorPreset[] = [
  { hex: '#1d7347', label: 'Forêt' },
  { hex: '#2563eb', label: 'Cobalt' },
  { hex: '#7c3aed', label: 'Violet' },
  { hex: '#db2777', label: 'Framboise' },
  { hex: '#d97706', label: 'Ambre' },
  { hex: '#0d9488', label: 'Sarcelle' },
  { hex: '#dc2626', label: 'Rubis' },
  { hex: '#4f46e5', label: 'Indigo' },
  { hex: '#059669', label: 'Émeraude' },
  { hex: '#475569', label: 'Ardoise' },
];

export const DEFAULT_SUBJECT_COLORS: Record<string, string> = {
  Général: '#475569',
  Mathématiques: '#2563eb',
  'Physique-Chimie': '#7c3aed',
  'SVT / Biologie': '#059669',
  'Informatique / NSI': '#0d9488',
  'Histoire-Géographie': '#d97706',
  Philosophie: '#db2777',
  'Français / Littérature': '#dc2626',
  'Économie / SES': '#4f46e5',
  Anglais: '#1d7347',
  'Espagnol / LV2': '#d97706',
  'Algèbre & Analyse': '#2563eb',
  'Probabilités & Stats': '#4f46e5',
  Algorithmique: '#0d9488',
  'Bases de données & Réseaux': '#059669',
  'Mécanique & Thermo': '#7c3aed',
  'Électronique & Auto': '#0d9488',
  'Biochimie & Génétique': '#059669',
  'Anatomie & Santé': '#dc2626',
  'Droit (Civil, Public, Affaires)': '#db2777',
  'Comptabilité & Finance': '#1d7347',
  'Gestion & Management': '#4f46e5',
  'Marketing & Stratégie': '#d97706',
  'Micro & Macroéconomie': '#2563eb',
  'Sociologie & Sciences Po': '#7c3aed',
  'Culture générale & Expression': '#dc2626',
};

export const DEFAULT_STEP_COLORS: string[] = [
  '#2563eb',
  '#7c3aed',
  '#059669',
  '#d97706',
];

export function getSubjectColor(
  subject: string,
  customMap?: Record<string, string>
): string {
  const key = subject.trim();
  if (!key) return '#475569';
  if (customMap?.[key]) return customMap[key];
  if (DEFAULT_SUBJECT_COLORS[key]) return DEFAULT_SUBJECT_COLORS[key];

  let h = 0;
  for (let i = 0; i < key.length; i++) {
    h = (h * 31 + key.charCodeAt(i)) >>> 0;
  }
  return SUBJECT_COLOR_PRESETS[h % SUBJECT_COLOR_PRESETS.length].hex;
}

export function hexToSoftBg(hex: string, alpha = 0.12): string {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
      return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }
  }
  return `color-mix(in srgb, ${hex} ${Math.round(alpha * 100)}%, transparent)`;
}
