'use client';

import { useEffect, useRef } from 'react';
import { buildLadderRows, formatNaira } from '../lib/sessions/ladder-view';
import { LadderRows } from './stage/ladder-rows';

export function MoneyLadder({ position, status, lastResult }: Readonly<{ position: number; status: string; lastResult: 'correct' | 'wrong' | 'timeout' | null }>) {
  const disclosureRef = useRef<HTMLDetailsElement>(null);
  const rows = buildLadderRows({ position, status, lastResult });
  useEffect(() => {
    const media = window.matchMedia('(min-width: 768px)');
    const syncOpen = () => { if (disclosureRef.current) disclosureRef.current.open = media.matches; };
    syncOpen();
    media.addEventListener('change', syncOpen);
    return () => media.removeEventListener('change', syncOpen);
  }, []);
  return <details ref={disclosureRef} className="min-w-0 rounded-sm border border-rule bg-forest p-3 md:contents">
    <summary className="min-h-11 cursor-pointer font-display text-xl font-semibold text-cream md:hidden">Prize ladder</summary>
    <div className="md:pt-3"><LadderRows rows={rows.map((row) => ({ ...row, amountText: formatNaira(row.amount) }))} /></div>
  </details>;
}
