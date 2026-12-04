import { useEffect, useRef, type ReactNode } from 'react';
import { trapDialogFocus } from '../dialogFocus';

interface DialogProps {
  /** Escape and the native cancel event. The caller decides whether it is allowed (for example while submitting). */
  onCancel: () => void;
  labelledBy?: string;
  describedBy?: string;
  label?: string;
  lang?: string;
  className?: string;
  /** Stop keydown at the dialog so global shortcuts do not fire behind it. */
  isolateKeys?: boolean;
  /** CSS selector of the element to focus first instead of the first button (the palette focuses its field). */
  initialFocus?: string;
  children: ReactNode;
}

/** The one modal (D11): showModal, focus on the first button (the safe action), focus trap, focus restored on close. */
export function Dialog({ onCancel, labelledBy, describedBy, label, lang, className, isolateKeys, initialFocus, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const previous = document.activeElement;
    const element = dialog.current!;
    element.showModal();
    element.querySelector<HTMLElement>(initialFocus ?? 'button')?.focus();
    return () => {
      element.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return (
    <dialog ref={dialog} className={className} aria-modal="true" aria-labelledby={labelledBy} aria-describedby={describedBy} aria-label={label} lang={lang}
      onCancel={(e) => { e.preventDefault(); onCancel(); }}
      onKeyDown={(e) => {
        if (isolateKeys) e.stopPropagation();
        if (e.key === 'Escape') { e.preventDefault(); onCancel(); }
        trapDialogFocus(e);
      }}>
      {children}
    </dialog>
  );
}
