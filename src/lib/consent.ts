/** Parent consent for children under 13 (COPPA). Until a parent says yes we ask the child for no name, email or password. */
export const CONSENT_VERSION = "2026-12-27";
const FLAG = "studylamb.under13";

export const isUnder13 = (age: unknown) => Number(age) >= 1 && Number(age) < 13;

/** Remembered on this device, so going back and typing an older age doesn't skip the parent step. */
export function markUnder13() {
  try { localStorage.setItem(FLAG, "1"); } catch { /* private browsing */ }
}
export function markedUnder13() {
  try { return localStorage.getItem(FLAG) === "1"; } catch { return false; }
}
