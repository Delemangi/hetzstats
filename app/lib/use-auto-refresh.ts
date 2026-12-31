import { useEffect } from 'react';
import { useRevalidator } from 'react-router';

const INTERVAL = 60_000;

// A refresh that fails would replace the page with an error, so the server is
// asked first whether it can be reached at all.
export const refreshIfReachable = async (revalidate: () => Promise<void>) => {
  if (!navigator.onLine) {
    return;
  }

  try {
    const answer = await fetch('/robots.txt', {
      cache: 'no-store',
      method: 'HEAD',
    });

    if (answer.ok) {
      await revalidate();
    }
  } catch {
    // Offline or asleep. The next round tries again.
  }
};

// Loads new prices every minute while the page is being looked at.
export const useAutoRefresh = () => {
  const { revalidate } = useRevalidator();

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void refreshIfReachable(revalidate);
      }
    }, INTERVAL);

    return () => {
      clearInterval(timer);
    };
  }, [revalidate]);
};
