import { BcryptPasswordHasher } from '../../src/infrastructure/security/bcryptPasswordHasher.js';
describe('BcryptPasswordHasher', () => {
  const hasher = new BcryptPasswordHasher(10);

  it('produces a valid bcrypt hash that does not equal plain text and differs across calls', async () => {
    const plain = 'Password123!';
    const hash1 = await hasher.hash(plain);
    const hash2 = await hasher.hash(plain);

    expect(hash1).not.toBe(plain);
    expect(hash1).toMatch(/^\$2[aby]\$\d{2}\$/);
    expect(hash1).not.toBe(hash2);
  });

  it('returns true for matching password and false for non-matching password', async () => {
    const plain = 'Password123!';
    const hash = await hasher.hash(plain);

    await expect(hasher.compare(plain, hash)).resolves.toBe(true);
    await expect(hasher.compare('WrongPassword123!', hash)).resolves.toBe(false);
  });

  it('rejects invalid saltRounds in constructor', () => {
    expect(() => new BcryptPasswordHasher(2)).toThrow();
    expect(() => new BcryptPasswordHasher(10.5)).toThrow();
  });
});