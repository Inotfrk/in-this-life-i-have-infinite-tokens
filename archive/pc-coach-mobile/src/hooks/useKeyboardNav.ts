import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { FOCUS_RING_STYLE } from '../theme/cartoonTokens.ts';

export interface KeyboardShortcutBinding {
  key: string;
  ctrlOrMeta?: boolean;
  handler: () => void;
}

export interface UseKeyboardNavOptions {
  enabled?: boolean;
  shortcuts?: ReadonlyArray<KeyboardShortcutBinding>;
}

interface KeyboardEventShape {
  key?: string;
  ctrlKey?: boolean;
  metaKey?: boolean;
  target?: { tagName?: string } | null;
  preventDefault?: () => void;
}

function isTextInputTarget(target: { tagName?: string } | null | undefined): boolean {
  const tag = typeof target?.tagName === 'string' ? target.tagName.toUpperCase() : '';
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
}

export function useKeyboardNav(options?: UseKeyboardNavOptions): {
  focusedId: string | null;
  getFocusProps: (id: string) => { focusable: true; onFocus: () => void; onBlur: () => void };
  getFocusStyle: (id: string) => typeof FOCUS_RING_STYLE | null;
  clearFocus: () => void;
} {
  const enabled = options?.enabled ?? true;
  const shortcutsRef = useRef<ReadonlyArray<KeyboardShortcutBinding>>(options?.shortcuts ?? []);
  shortcutsRef.current = options?.shortcuts ?? [];

  const [focusedId, setFocusedId] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    if (
      Platform.OS !== 'web' ||
      typeof window === 'undefined' ||
      typeof window.addEventListener !== 'function'
    ) {
      return;
    }

    const handleKeyDown = (rawEvent: unknown) => {
      const ev = rawEvent as KeyboardEventShape | null | undefined;
      if (!ev || typeof ev.key !== 'string') return;

      const pressedKey = ev.key;
      const normalizedPressed = pressedKey.toLowerCase();
      const hasCtrlOrMeta = Boolean(ev.ctrlKey || ev.metaKey);
      const inInput = isTextInputTarget(ev.target);

      const list = shortcutsRef.current;
      for (let i = 0; i < list.length; i += 1) {
        const binding = list[i];
        const wantsCtrlOrMeta = Boolean(binding.ctrlOrMeta);
        if (wantsCtrlOrMeta !== hasCtrlOrMeta) continue;
        if (inInput && !wantsCtrlOrMeta && normalizedPressed !== 'escape') continue;

        if (binding.key.toLowerCase() === normalizedPressed) {
          if (typeof ev.preventDefault === 'function') {
            ev.preventDefault();
          }
          binding.handler();
          return;
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      if (typeof window.removeEventListener === 'function') {
        window.removeEventListener('keydown', handleKeyDown);
      }
    };
  }, [enabled]);

  const getFocusProps = useCallback((id: string) => {
    return {
      focusable: true as const,
      onFocus: () => {
        setFocusedId(id);
      },
      onBlur: () => {
        setFocusedId((prev) => (prev === id ? null : prev));
      },
    };
  }, []);

  const getFocusStyle = useCallback(
    (id: string): typeof FOCUS_RING_STYLE | null => {
      return focusedId === id ? FOCUS_RING_STYLE : null;
    },
    [focusedId]
  );

  const clearFocus = useCallback(() => {
    setFocusedId(null);
  }, []);

  return {
    focusedId,
    getFocusProps,
    getFocusStyle,
    clearFocus,
  };
}
