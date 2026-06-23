import { createContext, useContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';

export interface Settings {
  perQuery: number;
  lang: string;
  delayBetween: number;
  searchTab: 'LATEST' | 'TOP';
  expand: boolean;
  location: string;
  within: number;
  comments: boolean;
  commentTop: number;
}

const DEFAULTS: Settings = { perQuery: 30, lang: 'en', delayBetween: 20, searchTab: 'LATEST', expand: true, location: '', within: 30, comments: false, commentTop: 15 };
const KEY = 'ti-settings';

interface SettingsContextType extends Settings {
  update: (patch: Partial<Settings>) => void;
}

const SettingsContext = createContext<SettingsContextType>({ ...DEFAULTS, update: () => {} });

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings>(() => {
    try {
      const raw = localStorage.getItem(KEY);
      // `comments` is dropped from the flow — always keep it off.
      return raw ? { ...DEFAULTS, ...JSON.parse(raw), comments: false } : DEFAULTS;
    } catch {
      return DEFAULTS;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(settings));
    } catch {
      /* ignore */
    }
  }, [settings]);

  const update = (patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch }));

  return <SettingsContext.Provider value={{ ...settings, update }}>{children}</SettingsContext.Provider>;
}

export const useSettings = () => useContext(SettingsContext);
