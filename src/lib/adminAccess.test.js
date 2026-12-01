import { describe, expect, it } from 'vitest';
import { checkIsAdmin } from './adminAccess';

const clientWith = (result) => ({ rpc: async () => result });

describe('checkIsAdmin', () => {
  it('allows when is_admin returns true', async () => {
    expect(await checkIsAdmin(clientWith({ data: true, error: null }))).toBe(true);
  });

  it('denies when is_admin returns false (e.g. OTP customer)', async () => {
    expect(await checkIsAdmin(clientWith({ data: false, error: null }))).toBe(false);
  });

  it('denies on unrelated errors', async () => {
    expect(
      await checkIsAdmin(clientWith({ data: null, error: { code: '42501', message: 'permission denied' } })),
    ).toBe(false);
  });

  it('does not lock admin out before the SQL script was run', async () => {
    expect(
      await checkIsAdmin(
        clientWith({ data: null, error: { code: 'PGRST202', message: 'Could not find the function public.is_admin' } }),
      ),
    ).toBe(true);
  });
});
