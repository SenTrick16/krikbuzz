import { useCallback, useState } from 'react';

export function useWicketAlerts() {
  const supported = typeof window !== 'undefined' && 'Notification' in window;
  const [enabled, setEnabled] = useState(() => {
    if (!supported) return false;
    return (
      Notification.permission === 'granted' &&
      localStorage.getItem('hud_wicket_alerts') === 'true'
    );
  });

  const toggleAlerts = useCallback(async () => {
    if (!supported) return false;
    if (enabled) {
      setEnabled(false);
      localStorage.setItem('hud_wicket_alerts', 'false');
      return false;
    }

    let perm = Notification.permission;
    if (perm === 'default') {
      perm = await Notification.requestPermission();
    }
    if (perm === 'granted') {
      setEnabled(true);
      localStorage.setItem('hud_wicket_alerts', 'true');
      return true;
    }
    return false;
  }, [supported, enabled]);

  const notifyWicket = useCallback(
    async (ball) => {
      if (!enabled || !supported || Notification.permission !== 'granted') return;
      const title = `WICKET! ${ball.dismissedPlayer || ball.batsman} departs`;
      const body = `${ball.battingTeam} ${ball.totalRuns}/${ball.totalWickets} (${ball.overs} ov) • ${ball.bowler}`;

      try {
        if ('serviceWorker' in navigator) {
          const reg = await navigator.serviceWorker.ready;
          if (reg?.showNotification) {
            await reg.showNotification(title, {
              body,
              icon: '/icon.svg',
              tag: `wicket-${ball.seq}`,
            });
            return;
          }
        }
        new Notification(title, { body, icon: '/icon.svg' });
      } catch {
        // Ignore notification errors in restricted contexts
      }
    },
    [enabled, supported],
  );

  return {
    supported,
    enabled,
    permission: supported ? Notification.permission : 'denied',
    toggleAlerts,
    notifyWicket,
  };
}
