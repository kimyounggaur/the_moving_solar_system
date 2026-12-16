import venusUrl from 'virtual:venus-probe-entry-url';
import {retryableImport,retryEntry} from '../retryable-import';

export const loadVenus=retryableImport(
 ()=>retryEntry<typeof import('./VenusProbeScreen')>(venusUrl,0),
 attempt=>retryEntry<typeof import('./VenusProbeScreen')>(venusUrl,attempt),
);
