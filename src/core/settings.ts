import type { AppData, Settings } from "../shared/contracts";

/**
 * Returns a new `AppData` with updated settings.
 */
export function updateSettings(data: AppData, settings: Settings): AppData {
  return {
    ...data,
    settings: { ...settings },
  };
}
