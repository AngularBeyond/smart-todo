export interface WorkspaceSettings {
  appearance: 'light' | 'dark' | 'system';
  startOfWeek: 'Monday' | 'Sunday';
  notifications: boolean;
  defaultList: string;
  dailyTaskLimit: number;
  maxLists: number;
}

export interface ToggleTwoFactorResponseData {
  isTwoFactorEnabled: boolean;
}
