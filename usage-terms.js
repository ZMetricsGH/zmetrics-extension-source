// Local acceptance of the bundled 1.5 terms; no identifier, timestamp or transmission.
export const TERMS_VERSION = "1.5";
export const TERMS_KEY = "zmetrics_terms_accepted_version";
export function readTerms(storage = chrome.storage.local, runtime = chrome.runtime) {
  return new Promise(resolve => {
    storage.get([TERMS_KEY], values => resolve(!runtime.lastError && values?.[TERMS_KEY] === TERMS_VERSION));
  });
}
export function acceptTerms(storage = chrome.storage.local, runtime = chrome.runtime) {
  return new Promise((resolve, reject) => {
    storage.set({ [TERMS_KEY]: TERMS_VERSION }, () => runtime.lastError
      ? reject(new Error("Could not save your choice. Please try again.")) : resolve());
  });
}
export async function requireTerms() {
  if (!await readTerms()) throw new Error("Please review and accept the terms in ZMetrics first.");
}
