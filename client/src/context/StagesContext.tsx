import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { stagesApi, type StageRecord } from '../api';

interface StagesContextValue {
  stages: StageRecord[];
  refresh: () => void;
}

const StagesContext = createContext<StagesContextValue>({ stages: [], refresh: () => {} });

export function StagesProvider({ children }: { children: React.ReactNode }) {
  const [stages, setStages] = useState<StageRecord[]>([]);

  const refresh = useCallback(() => {
    stagesApi.list().then(setStages).catch(() => {});
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  return (
    <StagesContext.Provider value={{ stages, refresh }}>
      {children}
    </StagesContext.Provider>
  );
}

export const useStages = () => useContext(StagesContext).stages;
export const useRefreshStages = () => useContext(StagesContext).refresh;
