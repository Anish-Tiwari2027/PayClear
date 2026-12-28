import { hashPassword, verifyPassword } from '../src/utils/crypto';

describe('password hashing', () => {
  it('stores a one-way hash and verifies the original password', async () => {
    const hash = await hashPassword('PayClear-test-password');
    expect(hash).not.toBe('PayClear-test-password');
    await expect(verifyPassword('PayClear-test-password', hash)).resolves.toBe(true);
    await expect(verifyPassword('incorrect-password', hash)).resolves.toBe(false);
  });
});
