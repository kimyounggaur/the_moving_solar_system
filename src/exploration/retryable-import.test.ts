import { describe, expect, it, vi } from 'vitest';
import { retryableImport } from './retryable-import';

describe('retryable entry imports', () => {
  it('shares the first pending import and successful module', async () => {
    const initial = vi.fn().mockResolvedValue({ loaded: true });
    const retry = vi.fn();
    const load = retryableImport(initial, retry);
    const request = load();
    expect(load()).toBe(request);
    await expect(request).resolves.toEqual({ loaded: true });
    expect(load()).toBe(request);
    expect(initial).toHaveBeenCalledTimes(1);
    expect(retry).not.toHaveBeenCalled();
  });
  it('retries failed URLs with distinct attempts and caches recovery', async () => {
    const initial = vi.fn().mockRejectedValue(new Error('offline'));
    const retry = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce('ready');
    const load = retryableImport(initial, retry);
    await expect(load()).rejects.toThrow('offline');
    await expect(load()).rejects.toThrow('offline');
    const recovered = load();
    await expect(recovered).resolves.toBe('ready');
    expect(load()).toBe(recovered);
    expect(initial).toHaveBeenCalledTimes(1);
    expect(retry.mock.calls).toEqual([[1], [2]]);
  });
});
