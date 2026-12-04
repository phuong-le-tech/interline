import { useState, type ReactNode, type Ref } from 'react';
import { useI18n } from '../i18n/useI18n';
import { Icon } from '../ui/Icon';
import { detectPlatform, modifierGlyph } from '../platform';

export type Destination = 'home' | 'settings';
const NAV_INDEX: Record<Destination, number> = { home: 0, settings: 2 };

interface ShellProps {
  destination: Destination;
  breadcrumb: string[];
  settingsDisabled?: boolean;
  settingsRef?: Ref<HTMLButtonElement>;
  onNavigate: (destination: Destination) => void;
  onSearch: () => void;
  /** Right side of the top bar: recording state and controls. */
  actions: ReactNode;
  view: string;
  children: ReactNode;
}

/** Rail (184 / 152 / 64 px) + top bar + scroll area with a centred column. Navigation is a view switch, no router. */
export function Shell({ destination, breadcrumb, settingsDisabled, settingsRef, onNavigate, onSearch, actions, view, children }: ShellProps) {
  const { t } = useI18n();
  const glyph = modifierGlyph(detectPlatform(navigator));
  const shortcut = `${glyph}${glyph.length > 1 ? ' ' : ''}K`;
  // The indicator slides only after a pointer activation: keyboard actions never animate.
  const [slide, setSlide] = useState(false);
  const go = (target: Destination) => (event: { detail: number }) => { setSlide(event.detail > 0); onNavigate(target); };
  const item = (target: Destination, label: string, icon: 'notes' | 'settings', ref?: Ref<HTMLButtonElement>, disabled?: boolean) => (
    <button type="button" ref={ref} className="nav-button" disabled={disabled} aria-label={label} aria-current={destination === target ? 'page' : undefined} onClick={go(target)}>
      <Icon name={icon} /><span>{label}</span>
    </button>
  );
  return (
    <div className="app-shell">
      <aside className="rail">
        <h2 className="brand">Interline</h2>
        <nav aria-label={t('main_navigation')} style={{ '--nav-index': NAV_INDEX[destination] } as React.CSSProperties}>
          <span className={`rail-indicator${slide ? ' sliding' : ''}`} aria-hidden="true" />
          {item('home', t('home'), 'notes')}
          <button type="button" className="nav-button" aria-label={t('search')} onClick={onSearch}><Icon name="search" /><span>{t('search')}</span></button>
          {item('settings', t('settings'), 'settings', settingsRef, settingsDisabled)}
        </nav>
        <p className="rail-lock"><Icon name="lock" />{t('on_this_mac')}</p>
      </aside>
      <div className="main-pane">
        <header className="topbar">
          <nav className="breadcrumbs" aria-label={t('breadcrumb')}>
            <ol>{breadcrumb.map((crumb, index) => <li key={crumb} aria-current={index === breadcrumb.length - 1 ? 'page' : undefined}>{crumb}</li>)}</ol>
          </nav>
          <div className="topbar-right">
            <button type="button" className="search-entry btn-quiet" aria-label={t('search_label')} onClick={onSearch}>
              <Icon name="search" /><span>{t('search')}</span><kbd>{shortcut}</kbd>
            </button>
            {actions}
          </div>
        </header>
        <main className="scroll-area">
          <div className="column" data-view={view}>{children}</div>
        </main>
      </div>
    </div>
  );
}
