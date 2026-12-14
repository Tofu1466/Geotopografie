import {AppMode} from '../types/geography';

interface TopBarProps {
  mode: AppMode;
  onModeChange: (mode: AppMode) => void;
  onNewRound: () => void;
  onToggleSidebar: () => void;
  sidebarOpen: boolean;
}

export function TopBar({
  mode,
  onModeChange,
  onNewRound,
  onToggleSidebar,
  sidebarOpen,
}: TopBarProps) {
  const navItems: {id: AppMode; label: string}[] = [
    {id: 'quiz', label: 'Quiz'},
    {id: 'explore', label: 'Atlas entdecken'},
    {id: 'list', label: 'Begriffsliste'},
  ];

  return (
    <header className="shrink-0 border-b border-slate-200 bg-white z-30">
      <div className="h-12 md:h-14 px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 md:gap-6 lg:gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 shrink">
          <button
            type="button"
            onClick={onToggleSidebar}
            className="lg:hidden px-2.5 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 whitespace-nowrap shrink-0 cursor-pointer"
            aria-expanded={sidebarOpen}
            aria-label="Themenmenü umschalten"
          >
            {sidebarOpen ? 'Menü zu' : 'Themen'}
          </button>
          <button
            type="button"
            onClick={() => onModeChange('quiz')}
            className="font-display text-base sm:text-lg font-semibold tracking-tight text-slate-900 whitespace-nowrap truncate text-left cursor-pointer"
          >
            Topografie Atlas
          </button>
        </div>

        {/* Zone 2 (md+): Concise single-line navigation links */}
        <nav
          className="hidden md:flex items-center gap-5 lg:gap-7 shrink-0"
          aria-label="Hauptnavigation"
        >
          {navItems.map((item) => {
            const active = mode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onModeChange(item.id)}
                className={`relative py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'text-sky-700'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute inset-x-0 -bottom-[15px] h-0.5 bg-sky-700"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onNewRound}
            className="px-3 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-white bg-sky-700 rounded-lg hover:bg-sky-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
          >
            Neue Runde
          </button>
        </div>
      </div>

      {/* Mobile Navigation Row (< md) so all tabs remain visible without clipping */}
      <nav
        className="md:hidden border-t border-slate-100 px-2 h-10 flex items-center justify-around gap-1"
        aria-label="Mobile Hauptnavigation"
      >
        {navItems.map((item) => {
          const active = mode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onModeChange(item.id)}
              className={`relative flex-1 h-full flex items-center justify-center px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                active
                  ? 'text-sky-700'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {item.label}
              {active && (
                <span
                  className="absolute inset-x-3 bottom-0 h-0.5 bg-sky-700"
                  aria-hidden="true"
                />
              )}
            </button>
          );
        })}
      </nav>
    </header>
  );
}
