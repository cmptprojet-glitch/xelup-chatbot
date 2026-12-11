import {
  AtomIcon,
  BarChart3Icon,
  BookOpenIcon,
  BrainCircuitIcon,
  BriefcaseIcon,
  CalculatorIcon,
  Code2Icon,
  CompassIcon,
  CpuIcon,
  DatabaseIcon,
  DnaIcon,
  FeatherIcon,
  GlobeIcon,
  HeartPulseIcon,
  LandmarkIcon,
  LanguagesIcon,
  MegaphoneIcon,
  ScaleIcon,
  SigmaIcon,
  TrendingUpIcon,
  WrenchIcon,
  type LucideIcon,
} from 'lucide-react';
import { getSubjectColor } from '../lib/subjectColors';
import { cn } from '../lib/utils';

const EXACT_SUBJECT_ICONS: Record<string, LucideIcon> = {
  Général: CompassIcon,
  Mathématiques: SigmaIcon,
  'Algèbre & Analyse': SigmaIcon,
  'Probabilités & Stats': BarChart3Icon,
  'Physique-Chimie': AtomIcon,
  'Mécanique & Thermo': WrenchIcon,
  'Électronique & Auto': CpuIcon,
  'SVT / Biologie': DnaIcon,
  'Biochimie & Génétique': DnaIcon,
  'Anatomie & Santé': HeartPulseIcon,
  'Informatique / NSI': Code2Icon,
  Algorithmique: Code2Icon,
  'Bases de données & Réseaux': DatabaseIcon,
  'Histoire-Géographie': LandmarkIcon,
  Philosophie: BrainCircuitIcon,
  'Français / Littérature': FeatherIcon,
  'Culture générale & Expression': BookOpenIcon,
  'Économie / SES': TrendingUpIcon,
  'Micro & Macroéconomie': TrendingUpIcon,
  'Comptabilité & Finance': CalculatorIcon,
  'Gestion & Management': BriefcaseIcon,
  'Marketing & Stratégie': MegaphoneIcon,
  'Droit (Civil, Public, Affaires)': ScaleIcon,
  'Sociologie & Sciences Po': GlobeIcon,
  Anglais: LanguagesIcon,
  'Espagnol / LV2': LanguagesIcon,
};

export function getSubjectIconComponent(subject: string): LucideIcon {
  const key = subject.trim();
  if (EXACT_SUBJECT_ICONS[key]) return EXACT_SUBJECT_ICONS[key];

  const low = key.toLowerCase();
  if (low.includes('math') || low.includes('algèb') || low.includes('analy')) return SigmaIcon;
  if (low.includes('prob') || low.includes('stat')) return BarChart3Icon;
  if (low.includes('phys') || low.includes('chim')) return AtomIcon;
  if (low.includes('méca') || low.includes('thermo') || low.includes('génie')) return WrenchIcon;
  if (low.includes('électr') || low.includes('auto') || low.includes('robot')) return CpuIcon;
  if (low.includes('base') || low.includes('donn') || low.includes('réseau') || low.includes('sql')) return DatabaseIcon;
  if (low.includes('info') || low.includes('nsi') || low.includes('algo') || low.includes('code')) return Code2Icon;
  if (low.includes('anat') || low.includes('sant') || low.includes('méd')) return HeartPulseIcon;
  if (low.includes('svt') || low.includes('bio') || low.includes('génét')) return DnaIcon;
  if (low.includes('droit') || low.includes('jurid')) return ScaleIcon;
  if (low.includes('compta') || low.includes('finan')) return CalculatorIcon;
  if (low.includes('gest') || low.includes('manag') || low.includes('rh')) return BriefcaseIcon;
  if (low.includes('market') || low.includes('comm')) return MegaphoneIcon;
  if (low.includes('éco') || low.includes('ses') || low.includes('macro')) return TrendingUpIcon;
  if (low.includes('hist') || low.includes('géo')) return LandmarkIcon;
  if (low.includes('socio') || low.includes('polit')) return GlobeIcon;
  if (low.includes('philo')) return BrainCircuitIcon;
  if (low.includes('fran') || low.includes('litt')) return FeatherIcon;
  if (low.includes('ang') || low.includes('esp') || low.includes('lv') || low.includes('lang') || low.includes('allem')) {
    return LanguagesIcon;
  }
  return BookOpenIcon;
}

export function SubjectIcon({
  subject,
  subjectColors,
  className,
  colored = true,
}: {
  subject: string;
  subjectColors?: Record<string, string>;
  className?: string;
  colored?: boolean;
}) {
  const Icon = getSubjectIconComponent(subject);
  const color = colored ? getSubjectColor(subject, subjectColors) : undefined;
  return (
    <Icon
      aria-hidden="true"
      className={cn('size-3.5 shrink-0', className)}
      style={color ? { color } : undefined}
    />
  );
}
