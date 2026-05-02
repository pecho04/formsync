import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { settings, type AppSettings } from '../api';

const DEFAULT_SETTINGS: AppSettings = {
  advisor_name: '',
  advisor_email: '',
  firm_name: '',
  auto_recurring: '0',
  stuck_threshold_days: '7',
  hidden_stages: '',
  stage_label_overrides: '{}',
};

interface AppSettingsContextValue {
  data: AppSettings;
  refresh: () => void;
}

const AppSettingsContext = createContext<AppSettingsContextValue>({
  data: DEFAULT_SETTINGS,
  refresh: () => {},
});

export function AppSettingsProvider({ children }: { children: React.ReactNode }) {
  const [s, setS] = useState<AppSettings>(DEFAULT_SETTINGS);

  const refresh = useCallback(() => {
    settings.get().then(setS).catch(() => {});
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <AppSettingsContext.Provider value={{ data: s, refresh }}>
      {children}
    </AppSettingsContext.Provider>
  );
}

export const useAppSettings = () => useContext(AppSettingsContext).data;
export const useRefreshSettings = () => useContext(AppSettingsContext).refresh;
