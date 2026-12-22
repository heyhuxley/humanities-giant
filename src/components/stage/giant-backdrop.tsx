'use client';

import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { giantDataHidden, shouldShowGiantImage } from './giant-visibility';

type Props = Readonly<{ children?: ReactNode; contained?: boolean }>;

const subscribeVisibility = (listener: () => void): (() => void) => {
  document.addEventListener('visibilitychange', listener);
  return () => document.removeEventListener('visibilitychange', listener);
};
const getVisibilitySnapshot = (): boolean => document.visibilityState === 'hidden';
const getServerSnapshot = (): boolean => false;

const subscribeSaveData = (listener: () => void): (() => void) => {
  try {
    const connection = (navigator as Navigator & { connection?: EventTarget }).connection;
    if (!connection) return () => undefined;
    connection.addEventListener('change', listener);
    return () => connection.removeEventListener('change', listener);
  } catch {
    return () => undefined;
  }
};
const getSaveDataSnapshot = (): boolean => {
  try {
    return Boolean((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData);
  } catch {
    return false;
  }
};

// Implements DESIGN.md sections 5, 7, 10 and 12.
export function GiantBackdrop({ children, contained = false }: Props) {
  const hidden = useSyncExternalStore(subscribeVisibility, getVisibilitySnapshot, getServerSnapshot);
  const saveData = useSyncExternalStore(subscribeSaveData, getSaveDataSnapshot, getServerSnapshot);
  const [imageFailed, setImageFailed] = useState(false);

  return (
    <div
      data-stage="giant"
      data-hidden={giantDataHidden(hidden)}
      aria-hidden="true"
      className={`${contained ? 'absolute' : 'fixed'} inset-0 -z-10 pointer-events-none overflow-hidden bg-ink`}
    >
      {shouldShowGiantImage({ saveData, imageFailed }) && (
        <img
          src="/art/giant.svg"
          alt=""
          decoding="async"
          loading="lazy"
          fetchPriority="low"
          onError={() => setImageFailed(true)}
        />
      )}
      <div className="absolute inset-0 bg-ink/70" />
      <div data-giant-glow className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_35%,var(--color-saffron)_0%,transparent_55%)] opacity-15" />
      {children}
    </div>
  );
}
