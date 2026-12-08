import rulebookUrl from 'virtual:rulebook-entry-url';
import { retryableImport, retryEntry } from './retryable-import';

// All launchers share the same successful module, including after retry.
export const loadRulebook = retryableImport(
  () => import('../rulebook/dialog'),
  attempt => retryEntry<typeof import('../rulebook/dialog')>(rulebookUrl, attempt),
);
