import { NavLink } from 'react-router-dom';
import { allNav } from './navItems';
import { useAuth } from '../../contexts/AuthContext';
import { useUnreadCount } from '../../hooks/useUnreadCount';
import { Avatar } from '../ui/Avatar';
import { cn } from '../../lib/utils';
import { HeartMark } from '../ui/HeartMark';

export function Sidebar() {
  const { profile, partner, coupleId, user, isSuperuser } = useAuth();
  const unread = useUnreadCount(user?.id, coupleId);

  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-beige bg-paper/70 px-3 py-6 md:flex lg:w-64">
      <div className="mb-6 px-3">
        <p className="font-script text-[44px] leading-none text-wine">Tryst</p>
        <p className="mt-1.5 font-serif text-[15px] text-muted">Essak <HeartMark className="h-3.5 w-3.5 text-rose-500" /> Ashnairah</p>
      </div>

      <nav className="flex-1 space-y-0.5 overflow-y-auto" aria-label="Primary navigation">
        {allNav
          .filter((item) => !item.superuserOnly || isSuperuser)
          .map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn(
                  'flex min-h-11 items-center gap-3 rounded-field px-3 text-[15px] transition',
                  isActive ? 'bg-candy font-extrabold text-paper shadow-soft' : 'font-medium text-charcoal-light hover:bg-paper/60'
                )
              }
            >
              <Icon className="h-[18px] w-[18px] shrink-0" />
              <span className="truncate">{label}</span>
              {to === '/notifications' && unread > 0 && (
                <span className="ml-auto rounded-full bg-wine px-2 py-0.5 text-[11px] font-semibold text-paper">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </NavLink>
          ))}
      </nav>

      <div className="mt-4 flex items-center gap-3 px-2">
        <div className="flex -space-x-2">
          <Avatar name={profile?.display_name || profile?.email || '?'} />
          {partner && <Avatar name={partner.display_name || partner.email} className="bg-sage-100 text-sage-700" />}
        </div>
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-ink">{profile?.display_name}</p>
          <p className="truncate text-[13px] text-muted">{partner ? `with ${partner.display_name}` : 'Waiting for partner'}</p>
        </div>
      </div>
    </aside>
  );
}
