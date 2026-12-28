import { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useInstallPrompt } from '../../hooks/useInstallPrompt';
import { isIOS } from '../../lib/push';
import { Button } from '../ui/Button';

const dismissedKey = 'tryst-install-banner-dismissed';

export function InstallBanner() {
  const { canPrompt, installed, promptInstall } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(() => window.localStorage.getItem(dismissedKey) === 'true');
  const isAppleMobile = isIOS();

  if (installed || dismissed || (!canPrompt && !isAppleMobile)) return null;

  const dismiss = () => {
    window.localStorage.setItem(dismissedKey, 'true');
    setDismissed(true);
  };

  return (
    <aside
      role="status"
      aria-label="Install Tryst"
      className="fixed inset-x-3 bottom-[calc(5.5rem+env(safe-area-inset-bottom))] z-50 mx-auto flex max-w-lg items-center gap-3 rounded-2xl border border-rose-200 bg-paper/95 p-3 shadow-[0_12px_36px_rgba(63,23,41,0.2)] backdrop-blur md:bottom-5"
    >
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-blush text-candy">
        {canPrompt ? <Download className="h-5 w-5" /> : <Share className="h-5 w-5" />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-serif text-sm font-semibold text-wine">Keep Tryst close</p>
        <p className="text-xs leading-relaxed text-charcoal-muted">
          {canPrompt ? 'Install Tryst on this device for quick access.' : 'In Safari, tap Share, then Add to Home Screen.'}
        </p>
      </div>
      {canPrompt && (
        <Button size="sm" className="shrink-0 px-3" onClick={() => void promptInstall()}>
          Install
        </Button>
      )}
      <button
        type="button"
        onClick={dismiss}
        aria-label="Dismiss install banner"
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-charcoal-muted transition hover:bg-blush hover:text-wine"
      >
        <X className="h-4 w-4" />
      </button>
    </aside>
  );
}
