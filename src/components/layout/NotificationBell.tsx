import { Link } from 'react-router-dom';
import { Bell } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useUnreadCount } from '../../hooks/useUnreadCount';

export function NotificationBell() {
  const { user, coupleId } = useAuth();
  const unread = useUnreadCount(user?.id, coupleId);

  return (
    <Link
      to="/notifications"
      className="relative flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-paper text-ink shadow-card transition hover:bg-cream"
      aria-label={`Notifications${unread > 0 ? `, ${unread} unread` : ''}`}
    >
      <Bell className="h-5 w-5" />
      {unread > 0 && (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-wine px-1 text-[11px] font-semibold text-paper ring-2 ring-ivory">
          {unread > 9 ? '9+' : unread}
        </span>
      )}
    </Link>
  );
}
