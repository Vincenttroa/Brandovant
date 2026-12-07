import { z } from 'zod';
import { publicFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { logChange, readSession, requireAdmin } from './auth.server';

export const SETTING_KEYS = [
  'supportContactName',
  'supportContactDetails',
  'organizationDetails',
  'policyContact',
  'termsAdditional',
  'privacyAdditional',
  'loginHelpAdditional',
  'welcomeMessage',
] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

async function readSettings() {
  const { records } = await zite.appSettings.findAll({ limit: 200 });
  const out = Object.fromEntries(SETTING_KEYS.map(k => [k, ''])) as Record<SettingKey, string>;
  for (const r of records) if ((SETTING_KEYS as readonly string[]).includes(r.key ?? '')) out[r.key as SettingKey] = r.value ?? '';
  return out;
}

/** Organization details shown on public pages (login help, terms, privacy). Contains no client data. */
export const getPublicSettings = publicFn({ method: 'GET', description: 'Public organization and policy details set by the admin' }).handler(readSettings);

export const adminSaveSettings = publicFn({ method: 'POST', description: 'Admin: updates organization and policy details' })
  .validator(z.object(Object.fromEntries(SETTING_KEYS.map(k => [k, z.string().max(6000)])) as Record<SettingKey, z.ZodString>))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    await zite.appSettings.bulkCreate({ records: SETTING_KEYS.map(key => ({ key, value: data[key] })), matchOn: ['key'] });
    await logChange(admin, { summary: 'Updated application settings', action: 'update', entity: 'Settings' });
  });

export const listHelpArticles = publicFn({ method: 'GET', description: 'Admin-written help articles that are visible' }).handler(async () => {
  const user = await readSession();
  const { records } = await zite.helpArticles.findAll({ sort: [{ field: 'sortOrder', direction: 'asc' }], limit: 500 });
  return records
    .filter(r => r.visible || user?.role === 'Admin')
    .map(r => ({ id: r.id, title: r.title ?? '', category: r.category ?? '', body: r.body ?? '', language: r.language || 'all', sortOrder: r.sortOrder ?? 0, visible: !!r.visible }));
});

export const adminSaveHelpArticle = publicFn({ method: 'POST', description: 'Admin: creates or updates a help article' })
  .validator(
    z.object({
      id: z.string().optional(),
      title: z.string().trim().min(1).max(200),
      category: z.string().max(80),
      body: z.string().min(1).max(20000),
      language: z.string().max(10),
      sortOrder: z.number().int(),
      visible: z.boolean(),
    }),
  )
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const { id, ...record } = data;
    if (id) await zite.helpArticles.update({ id, record });
    else await zite.helpArticles.create({ record });
    await logChange(admin, { summary: `Saved help article "${data.title}"`, action: id ? 'update' : 'create', entity: 'Help Article' });
  });

export const adminDeleteHelpArticle = publicFn({ method: 'POST', description: 'Admin: deletes a help article' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const a = await zite.helpArticles.findOne({ id: data.id });
    if (!a) throw new ZiteError('NOT_FOUND', 'Article not found.');
    await zite.helpArticles.delete({ id: a.id });
    await logChange(admin, { summary: `Deleted help article "${a.title}"`, action: 'delete', entity: 'Help Article' });
  });

export const adminChangeHistory = publicFn({ method: 'GET', description: 'Admin: change history log' })
  .validator(z.object({ search: z.string().max(100), offset: z.number().int().min(0) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const { records, hasMore } = await zite.changeHistory.findAll({
      filters: data.search ? { summary: { contains: data.search } } : {},
      sort: [{ field: 'at', direction: 'desc' }],
      limit: 50,
      offset: data.offset,
    });
    return {
      hasMore,
      items: records.map(r => ({
        id: r.id,
        summary: r.summary ?? '',
        admin: r.admin ?? '',
        action: r.action ?? '',
        entity: r.entity ?? '',
        affectedRecords: r.affectedRecords ?? '',
        businessName: r.businessName ?? '',
        revision: r.revision ?? null,
        at: r.at ?? null,
      })),
    };
  });

export const adminOverview = publicFn({ method: 'GET', description: 'Admin: dashboard counts' }).handler(async () => {
  await requireAdmin();
  const [biz, drafts, contentDrafts, open, unread, recent] = await Promise.all([
    zite.businesses.findAll({ limit: 2000 }),
    zite.dailyResults.findAll({ filters: { state: 'Draft' }, limit: 2000, fields: ['business'] }),
    zite.clientContent.findAll({ filters: { state: 'Draft' }, limit: 2000, fields: ['business'] }),
    zite.conversations.findAll({ filters: { status: 'Open' }, limit: 2000, fields: ['status'] }),
    zite.conversations.findAll({ filters: { unreadByAdmin: true }, limit: 2000, fields: ['status'] }),
    zite.changeHistory.findAll({ sort: [{ field: 'at', direction: 'desc' }], limit: 8 }),
  ]);
  const draftsBy = new Map<string, number>();
  for (const d of [...drafts.records, ...contentDrafts.records]) {
    const b = Array.isArray(d.business) ? d.business[0] : d.business;
    if (b) draftsBy.set(b, (draftsBy.get(b) ?? 0) + 1);
  }
  return {
    activeBusinesses: biz.records.filter(b => b.status !== 'Archived').length,
    pendingDrafts: drafts.records.length + contentDrafts.records.length,
    openConversations: open.records.length,
    unreadConversations: unread.records.length,
    businesses: biz.records
      .filter(b => b.status !== 'Archived')
      .map(b => ({ id: b.id, name: b.name ?? '', lastPublishedAt: b.lastPublishedAt ?? null, revision: b.publishedRevision ?? 0, drafts: draftsBy.get(b.id) ?? 0 })),
    recent: recent.records.map(r => ({ id: r.id, summary: r.summary ?? '', admin: r.admin ?? '', at: r.at ?? null })),
  };
});
