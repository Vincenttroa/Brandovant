import { z } from 'zod';
import { publicFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { first, logChange, requireAdmin } from './auth.server';
import { BASE_FIELDS } from './metrics';
import {
  contentDto,
  dailyDto,
  dailyKey,
  findAllPaged,
  inChunks,
  pendingContent,
  pendingDaily,
  publishedContent,
  publishedDaily,
} from './reporting.server';

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const num = z.number().finite().min(0).max(1e13).nullable();
const valuesSchema = z.object(Object.fromEntries(BASE_FIELDS.map(f => [f, num.optional()])) as Record<(typeof BASE_FIELDS)[number], z.ZodOptional<typeof num>>);
const COUNT_FIELDS: string[] = BASE_FIELDS.filter(f => f !== 'spend' && f !== 'purchaseValue');

function cleanValues(v: z.infer<typeof valuesSchema>) {
  const out: Record<string, number | null> = {};
  for (const f of BASE_FIELDS) {
    const x = v[f];
    if (x == null) {
      out[f] = null;
      continue;
    }
    if (COUNT_FIELDS.includes(f) && !Number.isInteger(x)) throw new ZiteError('BAD_REQUEST', `${f} must be a whole number.`);
    out[f] = f === 'spend' || f === 'purchaseValue' ? Math.round(x * 100) / 100 : x;
  }
  return out;
}

async function loadBusiness(id: string) {
  const b = await zite.businesses.findOne({ id });
  if (!b) throw new ZiteError('NOT_FOUND', 'Business not found.');
  return b;
}

export const adminGetDaily = publicFn({ method: 'GET', description: 'Admin: daily rows (published and draft) for a campaign and date range' })
  .validator(z.object({ campaignId: z.string(), start: DATE, end: DATE }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const campaign = await zite.campaigns.findOne({ id: data.campaignId });
    if (!campaign) throw new ZiteError('NOT_FOUND', 'Campaign not found.');
    const businessId = first(campaign.business)!;
    const business = await loadBusiness(businessId);
    const pointer = business.publishedRevision ?? 0;
    const [published, drafts] = await Promise.all([
      publishedDaily(businessId, pointer, data.start, data.end),
      findAllPaged(offset =>
        zite.dailyResults.findAll({
          filters: { campaign: campaign.id, reportDate: { gte: data.start, lte: data.end }, state: 'Draft' },
          limit: 2000,
          offset,
        }),
      ),
    ]);
    return {
      published: published.filter(p => p.campaignId === campaign.id),
      drafts: drafts.map(dailyDto),
    };
  });

/** Existing published + draft values for a set of keys, used by import previews. */
export const adminLookupDaily = publicFn({ method: 'POST', description: 'Admin: existing values for campaign/date keys before an import' })
  .validator(z.object({ businessId: z.string(), keys: z.array(z.object({ campaignId: z.string(), date: DATE })).max(5000) }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const business = await loadBusiness(data.businessId);
    if (!data.keys.length) return { published: [], drafts: [] };
    const dates = data.keys.map(k => k.date).sort();
    const start = dates[0];
    const end = dates[dates.length - 1];
    const [published, drafts] = await Promise.all([
      publishedDaily(business.id, business.publishedRevision ?? 0, start, end),
      findAllPaged(offset =>
        zite.dailyResults.findAll({
          filters: { business: business.id, state: 'Draft', reportDate: { gte: start, lte: end } },
          limit: 2000,
          offset,
        }),
      ),
    ]);
    const wanted = new Set(data.keys.map(k => dailyKey(k.campaignId, k.date)));
    return {
      published: published.filter(p => wanted.has(dailyKey(p.campaignId, p.date))),
      drafts: drafts.map(dailyDto).filter(d => wanted.has(dailyKey(d.campaignId, d.date))),
    };
  });

const draftRowSchema = z.object({ campaignId: z.string(), date: DATE, values: valuesSchema });

export const adminSaveDailyDrafts = publicFn({ method: 'POST', description: 'Admin: saves daily results as drafts (manual entry or import)' })
  .validator(z.object({ businessId: z.string(), source: z.string().max(60), rows: z.array(draftRowSchema).min(1).max(1000) }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const business = await loadBusiness(data.businessId);
    const { records: campaigns } = await zite.campaigns.findAll({ filters: { business: business.id }, limit: 2000 });
    const owned = new Set(campaigns.map(c => c.id));
    const seen = new Set<string>();
    for (const r of data.rows) {
      if (!owned.has(r.campaignId)) throw new ZiteError('BAD_REQUEST', 'A row references a campaign that does not belong to this business.');
      const k = dailyKey(r.campaignId, r.date);
      if (seen.has(k)) throw new ZiteError('BAD_REQUEST', `Duplicate rows for the same campaign and date (${r.date}).`);
      seen.add(k);
    }
    const dates = data.rows.map(r => r.date).sort();
    const existingDrafts = await findAllPaged(offset =>
      zite.dailyResults.findAll({
        filters: { business: business.id, state: 'Draft', reportDate: { gte: dates[0], lte: dates[dates.length - 1] } },
        limit: 2000,
        offset,
      }),
    );
    const draftByKey = new Map(existingDrafts.map(d => [d.recordKey ?? '', d]));
    const toCreate: Array<Record<string, unknown>> = [];
    const toUpdate: Array<{ id: string; record: Record<string, unknown> }> = [];
    for (const r of data.rows) {
      const k = dailyKey(r.campaignId, r.date);
      const values = cleanValues(r.values);
      const existing = draftByKey.get(k);
      if (existing) toUpdate.push({ id: existing.id, record: { ...values, source: data.source, editedBy: admin.username } });
      else
        toCreate.push({
          ...values,
          recordKey: k,
          business: business.id,
          campaign: r.campaignId,
          reportDate: r.date,
          state: 'Draft',
          source: data.source,
          editedBy: admin.username,
        });
    }
    for (let i = 0; i < toCreate.length; i += 100) {
      await zite.dailyResults.bulkCreate({ records: toCreate.slice(i, i + 100) as never });
    }
    await inChunks(toUpdate, 10, u => zite.dailyResults.update({ id: u.id, record: u.record as never }));
    await logChange(admin, {
      summary: `Saved ${data.rows.length} daily draft row(s) via ${data.source}`,
      action: 'draft',
      entity: 'Daily Results',
      records: data.rows.slice(0, 50).map(r => dailyKey(r.campaignId, r.date)),
      businessName: business.name,
    });
    return { created: toCreate.length, updated: toUpdate.length };
  });

export const adminDiscardDraft = publicFn({ method: 'POST', description: 'Admin: deletes an unpublished draft row' })
  .validator(z.object({ id: z.string(), kind: z.enum(['daily', 'content']) }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const table = data.kind === 'daily' ? zite.dailyResults : zite.clientContent;
    const row = await table.findOne({ id: data.id });
    if (!row || row.state !== 'Draft') throw new ZiteError('BAD_REQUEST', 'Only drafts can be discarded.');
    await table.delete({ id: row.id });
    await logChange(admin, { summary: `Discarded ${data.kind} draft`, action: 'discard', entity: data.kind === 'daily' ? 'Daily Results' : 'Client Content', records: [row.id] });
  });

// Client-facing content: notes, targets, exact-period reach summaries

export const adminListContent = publicFn({ method: 'GET', description: 'Admin: published and draft notes, targets and reach summaries' })
  .validator(z.object({ businessId: z.string() }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const business = await loadBusiness(data.businessId);
    const [published, pending] = await Promise.all([
      publishedContent(business.id, business.publishedRevision ?? 0),
      pendingContent(business.id, business.publishedRevision ?? 0),
    ]);
    return { published, drafts: pending.map(contentDto) };
  });

export const adminSaveContentDraft = publicFn({ method: 'POST', description: 'Admin: saves a note, target or reach summary as a draft' })
  .validator(
    z.object({
      businessId: z.string(),
      kind: z.enum(['note', 'target', 'reach_summary']),
      contentKey: z.string().max(200).optional(),
      campaignId: z.string().nullable(),
      title: z.string().max(200),
      body: z.string().max(8000),
      metric: z.string().max(40),
      value: z.number().finite().min(0).nullable(),
      value2: z.number().finite().min(0).nullable(),
      scopeStart: z.union([DATE, z.literal('')]),
      scopeEnd: z.union([DATE, z.literal('')]),
      withdrawn: z.boolean(),
    }),
  )
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    const business = await loadBusiness(data.businessId);
    if (data.campaignId) {
      const c = await zite.campaigns.findOne({ id: data.campaignId });
      if (!c || first(c.business) !== business.id) throw new ZiteError('BAD_REQUEST', 'Campaign does not belong to this business.');
    }
    if (data.kind === 'note' && !data.body.trim()) throw new ZiteError('BAD_REQUEST', 'Write the note text.');
    if (data.kind === 'target' && (!data.metric || data.value == null)) throw new ZiteError('BAD_REQUEST', 'Choose a metric and target value.');
    if (data.kind === 'reach_summary' && (!data.scopeStart || !data.scopeEnd || data.value == null)) {
      throw new ZiteError('BAD_REQUEST', 'Reach summaries need the exact start date, end date and reach.');
    }
    if (data.scopeStart && data.scopeEnd && data.scopeStart > data.scopeEnd) throw new ZiteError('BAD_REQUEST', 'The start date must be before the end date.');
    const scope = data.campaignId ?? 'all';
    const contentKey =
      data.contentKey ||
      (data.kind === 'target'
        ? `target:${scope}:${data.metric}`
        : data.kind === 'reach_summary'
          ? `reach:${scope}:${data.scopeStart}:${data.scopeEnd}`
          : `note:${crypto.randomUUID()}`);
    const record = {
      title: data.title,
      kind: data.kind,
      contentKey,
      business: business.id,
      campaign: data.campaignId,
      state: 'Draft',
      withdrawn: data.withdrawn,
      body: data.body,
      metric: data.metric,
      value: data.value,
      value2: data.value2,
      scopeStart: data.scopeStart,
      scopeEnd: data.scopeEnd,
      editedBy: admin.username,
    };
    const existing = await zite.clientContent.findOne({ filters: { business: business.id, contentKey, state: 'Draft' } });
    if (existing) await zite.clientContent.update({ id: existing.id, record });
    else await zite.clientContent.create({ record });
    await logChange(admin, { summary: `Saved ${data.kind.replace('_', ' ')} draft${data.withdrawn ? ' (withdrawal)' : ''}`, action: 'draft', entity: 'Client Content', records: [contentKey], businessName: business.name });
    return { contentKey };
  });

// Review and publish

export const adminPendingChanges = publicFn({ method: 'GET', description: 'Admin: drafts awaiting publication, with current published values' })
  .validator(z.object({ businessId: z.string() }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const business = await loadBusiness(data.businessId);
    const pointer = business.publishedRevision ?? 0;
    const [daily, content] = await Promise.all([pendingDaily(business.id, pointer), pendingContent(business.id, pointer)]);
    const dailyDtos = daily.map(dailyDto);
    const dates = dailyDtos.map(d => d.date).sort();
    const current = dates.length ? await publishedDaily(business.id, pointer, dates[0], dates[dates.length - 1]) : [];
    const curMap = new Map(current.map(c => [dailyKey(c.campaignId, c.date), c]));
    const curContent = await publishedContent(business.id, pointer);
    return {
      pointer,
      lastPublishedAt: business.lastPublishedAt ?? null,
      daily: dailyDtos.map(d => ({ ...d, current: curMap.get(dailyKey(d.campaignId, d.date)) ?? null })),
      content: content.map(contentDto).map(c => ({ ...c, current: curContent.find(p => p.contentKey === c.contentKey) ?? null })),
    };
  });

export const adminPublish = publicFn({ method: 'POST', description: 'Admin: publishes a reviewed batch of drafts as one revision' })
  .validator(z.object({ businessId: z.string(), dailyIds: z.array(z.string()).max(5000), contentIds: z.array(z.string()).max(1000), label: z.string().max(200) }))
  .handler(async ({ data }) => {
    const admin = await requireAdmin();
    if (!data.dailyIds.length && !data.contentIds.length) throw new ZiteError('BAD_REQUEST', 'Select at least one draft to publish.');
    const business = await loadBusiness(data.businessId);
    const pointer = business.publishedRevision ?? 0;
    const [daily, content] = await Promise.all([pendingDaily(business.id, pointer), pendingContent(business.id, pointer)]);
    const dailySel = daily.filter(d => data.dailyIds.includes(d.id));
    const contentSel = content.filter(c => data.contentIds.includes(c.id));
    if (dailySel.length !== data.dailyIds.length || contentSel.length !== data.contentIds.length) {
      throw new ZiteError('CONFLICT', 'Some selected drafts changed or no longer exist. Refresh and review again.');
    }
    const maxStray = Math.max(pointer, ...daily.map(d => d.revision ?? 0), ...content.map(c => c.revision ?? 0));
    const revision = maxStray + 1;
    // 1. Stamp every selected draft with the new revision. Clients still read revisions <= the old pointer.
    await inChunks(dailySel, 10, d => zite.dailyResults.update({ id: d.id, record: { state: 'Published', revision } }));
    await inChunks(contentSel, 10, c => zite.clientContent.update({ id: c.id, record: { state: 'Published', revision } }));
    // 2. Move the business pointer: the whole batch becomes visible at once.
    const now = new Date().toISOString();
    await zite.businesses.update({ id: business.id, record: { publishedRevision: revision, lastPublishedAt: now } });
    await zite.publications.create({
      record: { label: data.label || `Revision ${revision}`, business: business.id, revision, publishedBy: admin.username, recordCount: dailySel.length + contentSel.length },
    });
    // 3. Mark replaced versions as superseded (history is kept, never deleted).
    const keys = dailySel.map(d => d.recordKey ?? '');
    for (let i = 0; i < keys.length; i += 100) {
      const { records } = await zite.dailyResults.findAll({
        filters: { business: business.id, recordKey: { in: keys.slice(i, i + 100) }, state: 'Published', revision: { lt: revision } },
        limit: 2000,
      });
      await inChunks(records, 10, r => zite.dailyResults.update({ id: r.id, record: { state: 'Superseded' } }));
    }
    await logChange(admin, {
      summary: `Published revision ${revision}: ${dailySel.length} daily row(s), ${contentSel.length} note/target item(s)`,
      action: 'publish',
      entity: 'Publication',
      records: [...dailySel.map(d => d.recordKey ?? d.id), ...contentSel.map(c => c.contentKey ?? c.id)].slice(0, 80),
      businessName: business.name,
      revision,
    });
    return { revision };
  });

export const adminPublications = publicFn({ method: 'GET', description: 'Admin: publication history for a business' })
  .validator(z.object({ businessId: z.string() }))
  .handler(async ({ data }) => {
    await requireAdmin();
    const { records } = await zite.publications.findAll({
      filters: { business: data.businessId },
      sort: [{ field: 'revision', direction: 'desc' }],
      limit: 100,
    });
    return records.map(p => ({ id: p.id, label: p.label ?? '', revision: p.revision ?? 0, publishedBy: p.publishedBy ?? '', recordCount: p.recordCount ?? 0, publishedAt: p.publishedAt ?? null }));
  });
