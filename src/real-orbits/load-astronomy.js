import entryUrl from 'virtual:astronomy-entry-url';
import { retryableImport, retryEntry } from '../exploration/retryable-import.ts';

export const loadAstronomy = retryableImport(
  () => import('./astronomy-runtime.js'),
  attempt => retryEntry(entryUrl, attempt),
);
