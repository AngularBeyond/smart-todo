import { WorkspaceSettings } from '../models';

export const DEFAULT_SETTINGS: WorkspaceSettings = {
  appearance: 'light',
  startOfWeek: 'Monday',
  notifications: true,
  defaultList: 'My Tasks',
  dailyTaskLimit: 40,
  maxLists: 3,
};

export const SETTINGS_MESSAGES = {
  TWO_FACTOR_ENABLED: 'Two-factor authentication has been enabled.',
  TWO_FACTOR_DISABLED: 'Two-factor authentication has been disabled.',
} as const;
