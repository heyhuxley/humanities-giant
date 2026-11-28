'use client';

import { useEffect, useRef, useState } from 'react';
import { cueDelayMs, cuesForBatch, shouldTick } from './cue-map';
import { parseStoredPreference, serializePreference } from './preference';
import { createSoundEngine } from './sound-engine';

type StageMotionDetail = {
  events: string[];
  position: number;
  milestone: boolean;
  finishReason?: string | null;
};

export function addDocumentGestureListenerOnce(
  target: Document,
  listener: () => void,
): () => void {
  let attached = true;
  const events = ['pointerdown', 'keydown', 'touchstart'] as const;
  const once = () => {
    if (!attached) return;
    listener();
    attached = false;
    for (const eventName of events) target.removeEventListener(eventName, once);
  };
  for (const eventName of events) target.addEventListener(eventName, once);
  return () => {
    attached = false;
    for (const eventName of events) target.removeEventListener(eventName, once);
  };
}

export function SoundController() {
  const engineRef = useRef(createSoundEngine());
  const enabledRef = useRef(false);
  const [enabled, setEnabled] = useState(false);
  const [unlocked, setUnlocked] = useState(false);
  const countdownObserverRef = useRef<MutationObserver | null>(null);
  const bodyObserverRef = useRef<MutationObserver | null>(null);
  const previousSecondsRef = useRef<number | null>(null);

  useEffect(() => {
    let mounted = true;
    let storedPreference: unknown = null;
    try {
      storedPreference = localStorage.getItem('hg:sound');
    } catch {
      storedPreference = null;
    }
    const storedOn = parseStoredPreference(storedPreference) === 'on';
    enabledRef.current = storedOn;
    queueMicrotask(() => {
      if (mounted) setEnabled(storedOn);
    });

    const removeGestureListener = storedOn
      ? addDocumentGestureListenerOnce(document, () => {
      void engineRef.current.unlock().then(() => {
        if (mounted) setUnlocked(engineRef.current.isUnlocked());
      });
      })
      : null;

    return () => {
      mounted = false;
      removeGestureListener?.();
    };
  }, []);

  useEffect(() => {
    const engine = engineRef.current;
    const onStageMotion = (event: Event) => {
      if (!enabledRef.current || !engine.isUnlocked()) return;
      if (!(event instanceof CustomEvent)) return;
      const detail = event.detail as Partial<StageMotionDetail> | null;
      if (
        detail === null ||
        !Array.isArray(detail.events) ||
        typeof detail.position !== 'number' ||
        typeof detail.milestone !== 'boolean'
      ) {
        return;
      }
      const cues = cuesForBatch(detail.events, {
        position: detail.position,
        milestone: detail.milestone,
        finishReason: detail.finishReason ?? null,
      });
      for (const cue of cues) {
        engine.play(cue, { delayMs: cueDelayMs(cue, detail.events) });
      }
    };

    document.addEventListener('stage-motion', onStageMotion);

    const readSeconds = (element: Element): number | null => {
      const raw = element.getAttribute('data-seconds-left');
      if (raw === null || raw.trim() === '') return null;
      const value = Number(raw);
      return Number.isInteger(value) ? value : null;
    };

    const observeCountdown = () => {
      countdownObserverRef.current?.disconnect();
      countdownObserverRef.current = null;
      const element = document.querySelector('[data-stage="countdown-bar"]');
      if (element === null) return;

      previousSecondsRef.current = readSeconds(element);
      const observer = new MutationObserver((records) => {
        if (!enabledRef.current || !engine.isUnlocked()) return;
        if (!records.some((record) => record.type === 'attributes')) return;
        const nextSeconds = readSeconds(element);
        if (shouldTick(previousSecondsRef.current, nextSeconds)) engine.play('tick');
        previousSecondsRef.current = nextSeconds;
      });
      observer.observe(element, {
        attributes: true,
        attributeFilter: ['data-seconds-left'],
      });
      countdownObserverRef.current = observer;
    };

    observeCountdown();
    bodyObserverRef.current = new MutationObserver(() => observeCountdown());
    bodyObserverRef.current.observe(document.body, { childList: true });

    return () => {
      document.removeEventListener('stage-motion', onStageMotion);
      countdownObserverRef.current?.disconnect();
      bodyObserverRef.current?.disconnect();
      countdownObserverRef.current = null;
      bodyObserverRef.current = null;
      engine.dispose();
    };
  }, []);

  const toggle = async () => {
    const engine = engineRef.current;
    if (!enabledRef.current) {
      await engine.unlock();
      const nowUnlocked = engine.isUnlocked();
      setUnlocked(nowUnlocked);
      enabledRef.current = true;
      setEnabled(true);
      try {
        localStorage.setItem('hg:sound', serializePreference('on'));
      } catch {
        // The preference is cosmetic and storage can be unavailable.
      }
      if (nowUnlocked) engine.play('tick');
      return;
    }

    engine.stopAll();
    enabledRef.current = false;
    setEnabled(false);
    try {
      localStorage.setItem('hg:sound', serializePreference('off'));
    } catch {
      // The preference is cosmetic and storage can be unavailable.
    }
  };

  const visibleText = enabled
    ? unlocked
      ? 'Sound on'
      : 'Sound on (tap to start)'
    : 'Sound off';

  return (
    <button
      type="button"
      data-ui="sound-toggle"
      aria-pressed={enabled}
      onClick={() => {
        void toggle();
      }}
      className="fixed bottom-3 right-3 z-40 inline-flex min-h-11 items-center gap-2 border border-rule bg-slab px-3 py-2 text-sm font-semibold text-bone shadow-sm sm:bottom-4 sm:right-4"
    >
      <svg
        aria-hidden="true"
        className="size-5 shrink-0"
        viewBox="0 0 20 20"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      >
        {enabled ? (
          <>
            <path d="M3 8v4h3l4 3V5L6 8H3z" />
            <path d="M13 7.5c1.2 1.4 1.2 3.6 0 5" />
          </>
        ) : (
          <>
            <path d="M3 8v4h3l4 3V5L6 8H3z" />
            <path d="M12.5 8l4 4m0-4l-4 4" />
          </>
        )}
      </svg>
      <span>{visibleText}</span>
    </button>
  );
}
