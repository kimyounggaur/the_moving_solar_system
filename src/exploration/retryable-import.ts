/** Native ESM caches a rejected module URL. Retry a failed entry at a new URL,
 * sharing the successful or in-flight promise across all of its launchers. */
export function retryableImport<T>(initial: () => Promise<T>, retry: (attempt: number) => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | undefined;
  let failures = 0;
  return () => {
    if (!pending) {
      pending = (failures ? retry(failures) : initial()).catch(error => {
        failures++;
        pending = undefined;
        throw error;
      });
    }
    return pending;
  };
}

export function retryEntry<T>(entry: string, attempt: number): Promise<T> {
  const url = new URL(entry, document.baseURI);
  url.searchParams.set('retry', String(attempt));
  return import(/* @vite-ignore */ url.href) as Promise<T>;
}
