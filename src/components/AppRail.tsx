import {
  BarChart3Icon,
  BookOpenIcon,
  CalendarDaysIcon,
  CheckSquareIcon,
  LayersIcon,
  LayoutDashboardIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  SettingsIcon,
  SparklesIcon,
  XIcon,
} from 'lucide-react';
import { cn } from '../lib/utils';
import type { StudentProfile, XelupSection } from '../types/chat';
import { XpLevelBar } from './XpLevelBar';

interface NavItem {
  id: XelupSection;
  label: string;
  shortLabel: string;
  icon: typeof SparklesIcon;
  stepLabel?: string;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Accueil',
    icon: LayoutDashboardIcon,
  },
  {
    id: 'nova',
    label: 'Nova AI',
    shortLabel: 'Nova AI',
    icon: SparklesIcon,
  },
  {
    id: 'calendar',
    label: 'Emploi du temps',
    shortLabel: 'Agenda',
    icon: CalendarDaysIcon,
  },
  {
    id: 'tasks',
    label: 'Tâches',
    shortLabel: 'Tâches',
    icon: CheckSquareIcon,
  },
  {
    id: 'courses',
    label: 'Matières & Cours',
    shortLabel: 'Cours',
    icon: BookOpenIcon,
  },
  {
    id: 'flashcards',
    label: 'Annales & Cartes',
    shortLabel: 'Cartes',
    icon: LayersIcon,
  },
  {
    id: 'analytics',
    label: 'Analytique & XP',
    shortLabel: 'Stats',
    icon: BarChart3Icon,
  },
  {
    id: 'profile',
    label: 'Paramètres & Profil',
    shortLabel: 'Réglages',
    icon: SettingsIcon,
  },
];

interface AppRailProps {
  activeSection: XelupSection;
  onSelectSection: (section: XelupSection) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  isMobileOpen: boolean;
  onCloseMobile: () => void;
  profile: StudentProfile;
  activeTimerText?: string | null;
  totalXp?: number;
  streakDays?: number;
  appVersion?: string;
}

export function AppRail({
  activeSection,
  onSelectSection,
  isCollapsed,
  onToggleCollapse,
  isMobileOpen,
  onCloseMobile,
  profile,
  activeTimerText,
  totalXp = 0,
  streakDays = 0,
  appVersion = '1.5.0',
}: AppRailProps) {
  const renderRailContent = (collapsed: boolean) => (
    <div className="flex h-full flex-col bg-[var(--sidebar)] text-[var(--sidebar-foreground)]">
      {/* Brand Header */}
      <div className="flex h-14 items-center justify-between px-3.5">
        {!collapsed && (
          <button
            type="button"
            onClick={() => {
              onSelectSection('dashboard');
              onCloseMobile();
            }}
            className="text-[17px] font-bold tracking-tight text-[var(--foreground)] whitespace-nowrap shrink-0"
          >
            XELUP
          </button>
        )}
        <button
          type="button"
          onClick={isMobileOpen ? onCloseMobile : onToggleCollapse}
          className={cn(
            'flex size-8 items-center justify-center rounded-lg text-[var(--muted-foreground)] transition-colors hover:bg-[var(--sidebar-accent)] hover:text-[var(--foreground)]',
            collapsed && 'mx-auto'
          )}
          aria-label={collapsed ? 'Déplier la navigation' : 'Réduire la navigation'}
          title={collapsed ? 'Déplier la navigation' : 'Réduire la navigation'}
        >
          {isMobileOpen ? (
            <XIcon className="size-4" />
          ) : collapsed ? (
            <PanelLeftOpenIcon className="size-4" />
          ) : (
            <PanelLeftCloseIcon className="size-4" />
          )}
        </button>
      </div>

      {/* Navigation items */}
      <nav className="flex-1 space-y-1 px-2.5 pt-2" aria-label="Navigation XELUP">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSection(item.id);
                onCloseMobile();
              }}
              title={item.label}
              className={cn(
                'group/rail relative flex h-10 w-full items-center justify-between rounded-xl px-3 text-[13px] transition-colors whitespace-nowrap shrink-0',
                isActive
                  ? 'bg-[var(--background)] font-semibold text-[var(--foreground)] shadow-[var(--shadow-card)]'
                  : 'text-[var(--sidebar-foreground)] hover:bg-[var(--sidebar-accent)] hover:text-[var(--foreground)]',
                collapsed && 'justify-center px-0'
              )}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={cn(
                    'size-4 shrink-0 transition-transform duration-150 group-hover/rail:scale-105',
                    isActive ? 'text-[var(--primary)]' : 'opacity-70'
                  )}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </span>
              {collapsed && (
                <span className="pointer-events-none absolute left-full z-40 ml-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-2.5 py-1 text-[12px] font-medium text-[var(--foreground)] opacity-0 shadow-[var(--shadow-float)] transition-all duration-150 -translate-x-1 group-hover/rail:translate-x-0 group-hover/rail:opacity-100">
                  {item.label}
                </span>
              )}
              {!collapsed && item.id === 'tasks' && activeTimerText ? (
                <span className="font-mono text-[11px] font-semibold text-[var(--primary)] tabular-nums">
                  {activeTimerText}
                </span>
              ) : !collapsed && item.stepLabel ? (
                <span className="text-[11px] font-normal text-[var(--muted-foreground)]">
                  {item.stepLabel}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Footer: Profile summary + XP level bar + tagline */}
      <div className="border-t border-[var(--sidebar-border)] p-2.5 space-y-2">
        {!collapsed && (
          <button
            type="button"
            onClick={() => {
              onSelectSection('profile');
              onCloseMobile();
            }}
            className="flex w-full flex-col gap-1.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[var(--sidebar-accent)]"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate text-[13px] font-medium text-[var(--foreground)]">
                {profile.firstName.trim() || 'Profil étudiant'}
              </span>
              <span className="shrink-0 font-mono text-[10.5px] text-[var(--muted-foreground)] tabular-nums">
                {streakDays}j
              </span>
            </div>
            <XpLevelBar totalXp={totalXp} streakDays={streakDays} compact />
          </button>
        )}

        {!collapsed && (
          <div className="flex items-center justify-between px-2.5 pt-0.5 text-[11px] text-[var(--muted-foreground)]">
            <span className="truncate">Xelup : ton esprit, ton rythme.</span>
            <span className="shrink-0 font-mono text-[10px] opacity-75">
              v{appVersion}
            </span>
          </div>
        )}
      </div>
    </div>
  );

  // Mobile bottom tabs (5 primary destinations)
  const mobileBottomItems = NAV_ITEMS.filter((item) =>
    ['dashboard', 'nova', 'calendar', 'tasks', 'courses'].includes(item.id)
  );

  return (
    <>
      {/* Desktop navigation rail */}
      <aside
        className={cn(
          'hidden md:flex shrink-0 flex-col border-r border-[var(--sidebar-border)] transition-[width] duration-200 ease-out',
          isCollapsed ? 'w-[60px]' : 'w-[236px]'
        )}
      >
        {renderRailContent(isCollapsed)}
      </aside>

      {/* Mobile slide-over drawer */}
      {isMobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="relative z-50 flex h-full w-[264px] max-w-[85vw] flex-col shadow-[var(--shadow-float)]">
            {renderRailContent(false)}
          </aside>
        </div>
      )}

      {/* Mobile fixed bottom tab bar (compact height <= 56px) */}
      <nav
        aria-label="Navigation mobile"
        className="fixed right-0 bottom-0 left-0 z-30 grid h-14 grid-cols-5 border-t border-[var(--border)] bg-[var(--card)]/95 backdrop-blur-md md:hidden"
      >
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              className={cn(
                'flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors',
                isActive
                  ? 'text-[var(--primary)]'
                  : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
              )}
            >
              <Icon className="size-4" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
}
