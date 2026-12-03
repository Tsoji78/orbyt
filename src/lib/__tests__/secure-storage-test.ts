import { chunkedSecureStorage } from '../secure-storage';

describe('chunkedSecureStorage', () => {
  it('round-trips values larger than one SecureStore entry', async () => {
    const big = 'x'.repeat(5000) + 'end';
    await chunkedSecureStorage.setItem('sb-session', big);
    await expect(chunkedSecureStorage.getItem('sb-session')).resolves.toBe(big);
  });

  it('overwrites a longer value with a shorter one', async () => {
    await chunkedSecureStorage.setItem('k', 'a'.repeat(4000));
    await chunkedSecureStorage.setItem('k', 'short');
    await expect(chunkedSecureStorage.getItem('k')).resolves.toBe('short');
  });

  it('returns null after removal or for unknown keys', async () => {
    await chunkedSecureStorage.setItem('gone', 'value');
    await chunkedSecureStorage.removeItem('gone');
    await expect(chunkedSecureStorage.getItem('gone')).resolves.toBeNull();
    await expect(chunkedSecureStorage.getItem('never-set')).resolves.toBeNull();
  });
});
