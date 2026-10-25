export const sidebarPreferenceKey = 'nba-bet-motor.sidebar-collapsed';
export function readSidebarPreference(storage) {
  try { return storage.getItem(sidebarPreferenceKey) === 'true'; } catch { return false; }
}
export function writeSidebarPreference(storage, collapsed) {
  try { storage.setItem(sidebarPreferenceKey, String(collapsed)); } catch { /* Navigation also works without storage. */ }
}
