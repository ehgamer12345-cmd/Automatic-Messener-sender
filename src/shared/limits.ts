import type { Settings } from "./contracts";

export const CONTACT_NAME_MAX_LENGTH = 80;
export const TAG_MAX_LENGTH = 30;
export const MESSAGE_TITLE_MAX_LENGTH = 60;
export const MESSAGE_BODY_MAX_LENGTH = 4096;

export const DELAY_MIN_FLOOR_S = 5;
export const DELAY_MAX_CEILING_S = 600;
export const DAILY_LIMIT_MIN = 1;
export const DAILY_LIMIT_MAX = 1000;

export const DEFAULT_SETTINGS: Settings = {
  delayMinS: 20,
  delayMaxS: 60,
  dailyLimit: 50,
};

export const SCHEMA_VERSION = 1;
