import { z } from 'zod';
import { publicFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import {
  assertNotThrottled,
  assertPasswordPolicy,
  clearFailures,
  createSession,
  destroySession,
  first,
  hashPassword,
  logChange,
  normalizeUsername,
  readSession,
  recordFailure,
  requireUser,
  secretsEqual,
  USERNAME_RE,
  verifyPassword,
} from './auth.server';

export const getMe = publicFn({ method: 'GET', description: 'Returns the signed-in portal account, if any' }).handler(
  async () => readSession(),
);

export const login = publicFn({ method: 'POST', description: 'Signs in with a portal username and password' })
  .validator(z.object({ username: z.string().max(80), password: z.string().max(200), headerSession: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const username = normalizeUsername(data.username);
    await assertNotThrottled(username);
    const account = USERNAME_RE.test(username)
      ? await zite.accounts.findOne({ filters: { username } })
      : undefined;
    const ok = await verifyPassword(data.password, account?.passwordHash);
    let allowed = ok && !!account?.active;
    if (allowed && account!.role !== 'Admin') {
      const business = await zite.businesses.findOne({ id: first(account!.business) });
      allowed = !!business && business.status !== 'Archived';
    }
    if (!allowed || !account) {
      await recordFailure(username);
      throw new ZiteError('UNAUTHORIZED', 'Incorrect username or password, or the account is not active.');
    }
    await clearFailures(username);
    const token = await createSession(account.id, account.sessionVersion ?? 0);
    await zite.accounts.update({ id: account.id, record: { lastLoginAt: new Date().toISOString() } });
    return {
      role: account.role === 'Admin' ? ('Admin' as const) : ('Client' as const),
      // An embedded page can authenticate when the browser drops third-party cookies.
      sessionToken: data.headerSession ? token : undefined,
    };
  });

export const logout = publicFn({ method: 'POST', description: 'Ends the current portal session' }).handler(async () => {
  await destroySession();
  return { ok: true };
});

export const getSetupStatus = publicFn({ method: 'GET', description: 'Whether the first admin still needs to be created' }).handler(
  async () => {
    const admin = await zite.accounts.findOne({ filters: { role: 'Admin' } });
    return { needsSetup: !admin, keyConfigured: !!process.env.ZITE_SETUP_KEY };
  },
);

export const setupFirstAdmin = publicFn({ method: 'POST', description: 'Owner-only creation of the first admin with the setup key' })
  .validator(
    z.object({
      setupKey: z.string().min(1).max(500),
      username: z.string().max(80),
      displayName: z.string().max(80),
      password: z.string().max(200),
    }),
  )
  .handler(async ({ data }) => {
    await assertNotThrottled('__setup__');
    const existing = await zite.accounts.findOne({ filters: { role: 'Admin' } });
    if (existing) throw new ZiteError('FORBIDDEN', 'Setup has already been completed.');
    const key = process.env.ZITE_SETUP_KEY;
    if (!key || !(await secretsEqual(data.setupKey, key))) {
      await recordFailure('__setup__');
      throw new ZiteError('UNAUTHORIZED', 'The setup key is not correct.');
    }
    const username = normalizeUsername(data.username);
    if (!USERNAME_RE.test(username)) throw new ZiteError('BAD_REQUEST', 'Usernames use 3–40 letters, numbers, dots, dashes or underscores.');
    assertPasswordPolicy(data.password);
    const account = await zite.accounts.create({
      record: {
        username,
        displayName: data.displayName.trim() || username,
        passwordHash: await hashPassword(data.password),
        role: 'Admin',
        active: true,
        sessionVersion: 0,
        passwordChangedAt: new Date().toISOString(),
      },
    });
    await logChange('owner-setup', { summary: `Created first admin ${username}`, action: 'create', entity: 'Account', records: [account.id] });
    return { ok: true };
  });

export const changeOwnPassword = publicFn({ method: 'POST', description: 'Lets a signed-in account change its own password' })
  .validator(z.object({ current: z.string().max(200), next: z.string().max(200) }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const account = await zite.accounts.findOne({ id: user.accountId });
    if (!account || !(await verifyPassword(data.current, account.passwordHash))) {
      throw new ZiteError('BAD_REQUEST', 'Your current password is not correct.');
    }
    assertPasswordPolicy(data.next);
    const version = (account.sessionVersion ?? 0) + 1;
    await zite.accounts.update({
      id: account.id,
      record: { passwordHash: await hashPassword(data.next), sessionVersion: version, passwordChangedAt: new Date().toISOString() },
    });
    await destroySession();
    return { ok: true };
  });
