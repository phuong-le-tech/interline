import type { ReactNode } from 'react';

/** D7: neutral for info and permission explanations, owed (ochre) only for something owed, error (brick) only for failure. */
export function Banner({ tone = 'neutral', role, children }: { tone?: 'neutral' | 'owed' | 'error'; role?: 'alert' | 'status'; children: ReactNode }) {
  return <div className={`banner banner-${tone}`} role={role}>{children}</div>;
}
