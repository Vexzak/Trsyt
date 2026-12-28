import { NavLink } from 'react-router-dom';
import { primaryNav } from './navItems';
import { cn } from '../../lib/utils';

export function BottomNav() {
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 rounded-t-[28px] border-t-[3px] border-blush bg-paper backdrop-blur-md md:hidden"
      style={{
        paddingBottom: 'env(safe-area-inset-bottom)',
        paddingLeft: 'env(safe-area-inset-left)',
        paddingRight: 'env(safe-area-inset-right)'
      }}
      aria-label="Primary navigation"
    >
      <div className="mx-auto flex max-w-lg px-1 py-1.5">
        {primaryNav.map(({ to, label, shortLabel, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) =>
              cn(
                'flex min-h-12 min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-field text-[11px] transition',
                isActive ? 'font-extrabold text-wine' : 'font-semibold text-muted active:text-ink'
              )
            }
          >
            {({ isActive }) => (
              <>
                <span className={cn('flex h-7 w-14 items-center justify-center rounded-full transition', isActive && 'bg-candy text-paper shadow-soft')}>
                  <Icon className="h-5 w-5" strokeWidth={isActive ? 2.2 : 1.7} />
                </span>
                <span className="max-w-full truncate">{shortLabel ?? label}</span>
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}
