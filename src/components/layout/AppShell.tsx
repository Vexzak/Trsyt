import { Outlet } from 'react-router-dom';
import { WifiOff } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';
import { InstallBanner } from './InstallBanner';
import { useOnlineStatus } from '../../hooks/useOnlineStatus';

export function AppShell() {
  const online = useOnlineStatus();

  return (
    <div className="glow min-h-[100dvh] bg-ivory">
      <Sidebar />
      <div className="md:pl-60 lg:pl-64">
        {!online && (
          <div
            role="status"
            className="sticky top-0 z-40 flex items-center justify-center gap-2 bg-ink px-4 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] text-[13px] text-ivory"
          >
            <WifiOff className="h-4 w-4 shrink-0" />
            You're offline. Tryst needs a connection to show your private data.
          </div>
        )}
        <main className="mx-auto min-h-[100dvh] w-full max-w-5xl pb-[calc(6.5rem+env(safe-area-inset-bottom))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] pt-[max(1.25rem,env(safe-area-inset-top))] md:px-8 md:pb-12 md:pt-10">
          <Outlet />
        </main>
      </div>
      <BottomNav />
      <InstallBanner />
    </div>
  );
}
