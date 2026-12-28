/** Where this add-on's own settings are read and kept. Only who may manage add-ons is told them. */
import { api, useAsk, type Asked } from '@adminium/add-on-books-console/parts';
import { createContext, useContext } from 'react';

import type { FileSettings } from '../contract.ts';

export interface SettingsDoor {
  /** Null: this person is not told. */
  read(): Promise<FileSettings | null>;
  /** Only what is named here changes. */
  save(values: FileSettings): Promise<unknown>;
}
const KEY = 'accounting-datev';
export const SERVER: SettingsDoor = {
  read: async () => (await api.get<{ addOns: readonly { key: string; settingValues?: FileSettings }[] }>('/api/v1/add-ons')).addOns.find((one) => one.key === KEY)?.settingValues ?? null,
  save: (values) => api.put(`/api/v1/add-ons/${KEY}/settings`, { values }),
};
export const SettingsContext = createContext<SettingsDoor>(SERVER);
export const useSettingsDoor = (): SettingsDoor => useContext(SettingsContext);
export function useDatevSettings(may: boolean): Asked<FileSettings | null> {
  const door = useSettingsDoor();
  return useAsk(may ? 'datev settings' : null, () => door.read());
}
