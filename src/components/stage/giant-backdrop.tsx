'use client';

import { useEffect, useState, type ReactNode } from 'react';

// DESIGN.md section 5: decorative GiantBackdrop.
type Props = Readonly<{
  children?: ReactNode;
  contained?: boolean;
}>;

type SaveDataNavigator = Navigator & {
  connection?: { saveData?: boolean };
};

export function GiantBackdrop({ children, contained = false }: Props) {
  const [saveData, setSaveData] = useState(false);
  const [imageVisible, setImageVisible] = useState(true);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const updateVisibility = () => {
      setHidden(document.visibilityState === 'hidden');
    };
    queueMicrotask(() => {
      try {
        const connection = (navigator as SaveDataNavigator).connection;
        setSaveData(connection?.saveData === true);
      } catch {
        setSaveData(false);
      }
      updateVisibility();
    });
    document.addEventListener('visibilitychange', updateVisibility);
    return () => document.removeEventListener('visibilitychange', updateVisibility);
  }, []);

  const showImage = imageVisible && !saveData;
  return (
    <div
      aria-hidden="true"
      data-stage="giant"
      data-hidden={hidden ? 'true' : 'false'}
      className={`${contained ? 'absolute' : 'fixed'} pointer-events-none inset-0 z-0 overflow-hidden bg-ink`}
    >
      {showImage ? (
        <>
          <div
            data-giant-glow
            className="absolute bottom-[-12%] left-1/2 h-[70%] w-[70%] -translate-x-1/2 rounded-full bg-saffron/10 blur-3xl"
          />
          <div className="absolute inset-0 bg-ink/45" />
          <div className="absolute inset-0 bg-gradient-to-t from-ink via-ink/20 to-transparent" />
          <img
            data-giant-breathe
            src="/art/giant.svg"
            alt=""
            aria-hidden="true"
            decoding="async"
            loading="lazy"
            fetchPriority="low"
            onError={() => setImageVisible(false)}
            className="absolute bottom-0 left-1/2 h-[92%] w-[92%] max-w-[800px] -translate-x-1/2 object-contain object-bottom opacity-20 origin-[50%_100%]"
          />
        </>
      ) : null}
      {children}
    </div>
  );
}
