import { z } from 'zod';
import { publicFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import {
  assertPasswordPolicy,
  first,
  hashPassword,
  logChange,
  normalizeUsername,
  requireAdmin,
  USERNAME_RE,
} from './auth.server';

const TZ_OK = (tz: string) => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const adminListBusinesses = publicFn({ method: 'GET', description: 'Admin: lists client businesses with their account' }).handler(
  async () => {
    await requireAdmin();
    const [biz, accounts, campaigns] = await Promise.all([
      zite.businesses.findAll({ limit: 2000, sort: [{ field: 'name', direction: 'asc' }] }),
      zite.accounts.findAll({ filters: { role: 'Client' }, limit: 2000 }),
      zite.campaigns.findAll({ limit: 2000 }),
    ]);
    return biz.records.map(b => {
      const acct = accounts.records.find(a => first(a.business) === b.id);
      return {
        id: b.id,
        name: b.name ?? '',
        currency: b.currency || 'PHP',
        timezone: b.timezone || 'Asia/Manila',
        status: b.status || 'Active',
        publishedRevision: b.publishedRevision ?? 0,
        lastPublishedAt: b.lastPublishedAt ?? null,
        attributionNote: b.attributionNote ?? '',
        internalNotes: b.internalNotes ?? '',
        campaignCount: campaigns.records.filter(c => first(c.business) === b.id).length,
        account: acct
          ? {
              id: acct.id,
              username: acct.username ?? '',
              displayName: acct.displayName ?? '',
              active: !!acct.active,
              lastLoginAt: acct.lastLoginAt ?? null,
              passwordChangedAt: acct.passwordChangedAt ?? null,
            }
          : null,
      };
    });
  },
);

export const adminSaveBusiness = publicFn({ method: 'POST', description: 'Admin: creates or updates a client business' })
  .validator(
    z.object({
      id: z.string().optional(),
      name: z.string().trim().min(1).max(120),
      currency: z.string().trim().regex(/^[A-Z]{3}$/),
      timezone: z.string().trim().min(1).max(60),
      attributionNote: z.string().max(2000),
      internalNotes: z.string().max(4000),
    }),
  )
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    if (!TZ_OK(data.timezone)) throw new ZiteError('BAD_REQUEST', 'Unknown timezone.');
    const record = {
      name: data.name,
      currency: data.currency,
      timezone: data.timezone,
      attributionNote: data.attributionNote,
      internalNotes: data.internalNotes,
    };
    if (data.id) {
      await zite.businesses.update({ id: data.id, record });
      await logChange(admin, { summary: `Updated business ${data.name}`, action: 'update', entity: 'Business', records: [data.id], businessName: data.name });
      return { id: data.id };
    }
    const created = await zite.businesses.create({ record: { ...record, status: 'Active', publishedRevision: 0 } });
    await logChange(admin, { summary: `Created business ${data.name}`, action: 'create', entity: 'Business', records: [created.id], businessName: data.name });
    return { id: created.id };
  });

export const adminSetBusinessStatus = publicFn({ method: 'POST', description: 'Admin: archives or reactivates a business' })
  .validator(z.object({ id: z.string(), status: z.enum(['Active', 'Archived']) }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const b = await zite.businesses.findOne({ id: data.id });
    if (!b) throw new ZiteError('NOT_FOUND', 'Business not found.');
    await zite.businesses.update({ id: b.id, record: { status: data.status } });
    await logChange(admin, { summary: `${data.status === 'Archived' ? 'Archived' : 'Reactivated'} business ${b.name}`, action: 'status', entity: 'Business', records: [b.id], businessName: b.name });
  });

async function assertUsernameFree(username: string) {
  if (!USERNAME_RE.test(username)) throw new ZiteError('BAD_REQUEST', 'Usernames use 3–40 lowercase letters, numbers, dots, dashes or underscores.');
  const taken = await zite.accounts.findOne({ filters: { username } });
  if (taken) throw new ZiteError('CONFLICT', 'That username is already in use.');
}

export const adminCreateClientAccount = publicFn({ method: 'POST', description: "Admin: creates a business's shared client login" })
  .validator(z.object({ businessId: z.string(), username: z.string().max(80), displayName: z.string().max(80), password: z.string().max(200) }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const business = await zite.businesses.findOne({ id: data.businessId });
    if (!business) throw new ZiteError('NOT_FOUND', 'Business not found.');
    const existing = await zite.accounts.findAll({ filters: { business: business.id, role: 'Client' }, limit: 5 });
    if (existing.records.length) throw new ZiteError('CONFLICT', 'This business already has its shared account. Reset its password instead.');
    const username = normalizeUsername(data.username);
    await assertUsernameFree(username);
    assertPasswordPolicy(data.password);
    const acct = await zite.accounts.create({
      record: {
        username,
        displayName: data.displayName.trim() || business.name || username,
        passwordHash: await hashPassword(data.password),
        role: 'Client',
        business: business.id,
        active: true,
        sessionVersion: 0,
        passwordChangedAt: new Date().toISOString(),
      },
    });
    await logChange(admin, { summary: `Created client account ${username}`, action: 'create', entity: 'Account', records: [acct.id], businessName: business.name });
    return { id: acct.id };
  });

export const adminCreateAdminAccount = publicFn({ method: 'POST', description: 'Admin: creates another admin login' })
  .validator(z.object({ username: z.string().max(80), displayName: z.string().max(80), password: z.string().max(200) }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const username = normalizeUsername(data.username);
    await assertUsernameFree(username);
    assertPasswordPolicy(data.password);
    const acct = await zite.accounts.create({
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
    await logChange(admin, { summary: `Created admin account ${username}`, action: 'create', entity: 'Account', records: [acct.id] });
  });

export const adminListAdmins = publicFn({ method: 'GET', description: 'Admin: lists admin logins' }).handler(async () => {
  const me = await requireAdmin();
  const { records } = await zite.accounts.findAll({ filters: { role: 'Admin' }, limit: 200 });
  return records.map(a => ({
    id: a.id,
    username: a.username ?? '',
    displayName: a.displayName ?? '',
    active: !!a.active,
    lastLoginAt: a.lastLoginAt ?? null,
    isMe: a.id === me.accountId,
  }));
});

export const adminResetPassword = publicFn({ method: 'POST', description: "Admin: sets a new password and signs the account out everywhere" })
  .validator(z.object({ accountId: z.string(), password: z.string().max(200) }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const acct = await zite.accounts.findOne({ id: data.accountId });
    if (!acct) throw new ZiteError('NOT_FOUND', 'Account not found.');
    assertPasswordPolicy(data.password);
    await zite.accounts.update({
      id: acct.id,
      record: {
        passwordHash: await hashPassword(data.password),
        sessionVersion: (acct.sessionVersion ?? 0) + 1,
        passwordChangedAt: new Date().toISOString(),
      },
    });
    await logChange(admin, { summary: `Reset password for ${acct.username}`, action: 'password-reset', entity: 'Account', records: [acct.id] });
  });

export const adminSetAccountActive = publicFn({ method: 'POST', description: 'Admin: activates or deactivates a login' })
  .validator(z.object({ accountId: z.string(), active: z.boolean() }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    if (data.accountId === admin.accountId && !data.active) throw new ZiteError('BAD_REQUEST', 'You cannot deactivate your own account.');
    const acct = await zite.accounts.findOne({ id: data.accountId });
    if (!acct) throw new ZiteError('NOT_FOUND', 'Account not found.');
    await zite.accounts.update({
      id: acct.id,
      record: { active: data.active, sessionVersion: (acct.sessionVersion ?? 0) + 1 },
    });
    await logChange(admin, { summary: `${data.active ? 'Activated' : 'Deactivated'} account ${acct.username}`, action: 'status', entity: 'Account', records: [acct.id] });
  });

// Campaigns

export const adminListCampaigns = publicFn({ method: 'GET', description: 'Admin: lists campaigns' })
  .validator(z.object({ businessId: z.string().optional() }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const { records } = await zite.campaigns.findAll({
      filters: data.businessId ? { business: data.businessId } : {},
      limit: 2000,
      sort: [{ field: 'name', direction: 'asc' }],
    });
    return records.map(c => ({
      id: c.id,
      name: c.name ?? '',
      businessId: first(c.business) ?? '',
      metaCampaignId: c.metaCampaignId ?? '',
      platform: c.platform ?? 'Facebook & Instagram',
      metaObjective: c.metaObjective ?? '',
      outcomeCategory: c.outcomeCategory ?? 'sales',
      primaryResultMetric: c.primaryResultMetric ?? '',
      attributionSetting: c.attributionSetting ?? '',
      status: c.status ?? 'Active',
    }));
  });

export const adminSaveCampaign = publicFn({ method: 'POST', description: 'Admin: creates or updates a campaign definition' })
  .validator(
    z.object({
      id: z.string().optional(),
      businessId: z.string(),
      name: z.string().trim().min(1).max(200),
      metaCampaignId: z.string().trim().max(40).regex(/^\d*$/),
      platform: z.enum(['Facebook', 'Instagram', 'Facebook & Instagram']),
      metaObjective: z.string().max(80),
      outcomeCategory: z.enum(['sales', 'leads', 'messages', 'awareness', 'traffic', 'engagement']),
      primaryResultMetric: z.string().max(40),
      attributionSetting: z.string().max(120),
    }),
  )
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const business = await zite.businesses.findOne({ id: data.businessId });
    if (!business) throw new ZiteError('NOT_FOUND', 'Business not found.');
    const record = {
      name: data.name,
      business: business.id,
      metaCampaignId: data.metaCampaignId,
      platform: data.platform,
      metaObjective: data.metaObjective,
      outcomeCategory: data.outcomeCategory,
      primaryResultMetric: data.primaryResultMetric,
      attributionSetting: data.attributionSetting,
    };
    if (data.metaCampaignId) {
      const dup = await zite.campaigns.findOne({ filters: { metaCampaignId: data.metaCampaignId, business: business.id } });
      if (dup && dup.id !== data.id) throw new ZiteError('CONFLICT', 'Another campaign for this business already uses that Meta campaign ID.');
    }
    if (data.id) {
      const existing = await zite.campaigns.findOne({ id: data.id });
      if (!existing || first(existing.business) !== business.id) throw new ZiteError('NOT_FOUND', 'Campaign not found.');
      await zite.campaigns.update({ id: data.id, record });
      await logChange(admin, { summary: `Updated campaign ${data.name}`, action: 'update', entity: 'Campaign', records: [data.id], businessName: business.name });
      return { id: data.id };
    }
    const created = await zite.campaigns.create({ record: { ...record, status: 'Active' } });
    await logChange(admin, { summary: `Created campaign ${data.name}`, action: 'create', entity: 'Campaign', records: [created.id], businessName: business.name });
    return { id: created.id };
  });

export const adminSetCampaignStatus = publicFn({ method: 'POST', description: 'Admin: archives or reactivates a campaign' })
  .validator(z.object({ id: z.string(), status: z.enum(['Active', 'Archived']) }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const c = await zite.campaigns.findOne({ id: data.id });
    if (!c) throw new ZiteError('NOT_FOUND', 'Campaign not found.');
    await zite.campaigns.update({ id: c.id, record: { status: data.status } });
    await logChange(admin, { summary: `${data.status === 'Archived' ? 'Archived' : 'Reactivated'} campaign ${c.name}`, action: 'status', entity: 'Campaign', records: [c.id] });
  });
