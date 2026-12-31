import { useEffect } from 'react';
import { useRevalidator } from 'react-router';

const INTERVAL = 60_000;

// Loads new prices every minute while the page is being looked at.
export const useAutoRefresh = () => {
  const { revalidate } = useRevalidator();

  useEffect(() => {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        void revalidate();
      }
    }, INTERVAL);

    return () => {
      clearInterval(timer);
    };
  }, [revalidate]);
};
