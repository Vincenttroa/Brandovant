import { zite } from 'zitejs/db';
import { BASE_FIELDS, type DailyValues } from './metrics';
import { first } from './auth.server';

type DailyRec = Awaited<ReturnType<typeof zite.dailyResults.findOne>> & {};
type ContentRec = Awaited<ReturnType<typeof zite.clientContent.findOne>> & {};

export const dailyKey = (campaignId: string, date: string) => `${campaignId}|${date}`;

export function dailyDto(r: DailyRec) {
  const values: DailyValues = {};
  for (const f of BASE_FIELDS) {
    const v = (r as Record<string, unknown>)[f];
    values[f] = typeof v === 'number' && Number.isFinite(v) ? v : null;
  }
  return {
    id: r.id,
    campaignId: first(r.campaign) ?? '',
    date: r.reportDate ?? '',
    state: (r.state ?? 'Draft') as string,
    revision: r.revision ?? null,
    source: r.source ?? '',
    editedBy: r.editedBy ?? '',
    values,
  };
}
export type DailyDto = ReturnType<typeof dailyDto>;

export function contentDto(r: ContentRec) {
  return {
    id: r.id,
    kind: (r.kind ?? 'note') as 'note' | 'target' | 'reach_summary',
    contentKey: r.contentKey ?? '',
    campaignId: first(r.campaign) ?? null,
    state: r.state ?? 'Draft',
    revision: r.revision ?? null,
    withdrawn: !!r.withdrawn,
    title: r.title ?? '',
    body: r.body ?? '',
    metric: r.metric ?? '',
    value: r.value ?? null,
    value2: r.value2 ?? null,
    scopeStart: r.scopeStart ?? '',
    scopeEnd: r.scopeEnd ?? '',
    editedBy: r.editedBy ?? '',
    updatedAt: (r as { updatedAt?: string }).updatedAt ?? null,
  };
}
export type ContentDto = ReturnType<typeof contentDto>;

async function findAllPaged<T>(
  fetchPage: (offset: number) => Promise<{ records: T[]; hasMore: boolean }>,
  max = 20000,
): Promise<T[]> {
  const out: T[] = [];
  let offset = 0;
  while (out.length < max) {
    const page = await fetchPage(offset);
    out.push(...page.records);
    if (!page.hasMore || page.records.length === 0) break;
    offset += page.records.length;
  }
  return out;
}

/** The newest published version of every row at or below the business's published revision. */
function latestByKey<T extends { revision?: number; recordKey?: string; contentKey?: string }>(rows: T[], keyOf: (r: T) => string) {
  const best = new Map<string, T>();
  for (const r of rows) {
    const k = keyOf(r);
    const cur = best.get(k);
    if (!cur || (r.revision ?? 0) > (cur.revision ?? 0)) best.set(k, r);
  }
  return [...best.values()];
}

export async function publishedDaily(businessId: string, pointer: number, start: string, end: string) {
  if (pointer <= 0) return [];
  const rows = await findAllPaged(offset =>
    zite.dailyResults.findAll({
      filters: {
        business: businessId,
        reportDate: { gte: start, lte: end },
        state: { in: ['Published', 'Superseded'] },
        revision: { lte: pointer },
      },
      limit: 2000,
      offset,
    }),
  );
  return latestByKey(rows, r => r.recordKey ?? '').map(dailyDto);
}

export async function publishedContent(businessId: string, pointer: number) {
  if (pointer <= 0) return [];
  const rows = await findAllPaged(offset =>
    zite.clientContent.findAll({
      filters: { business: businessId, state: { in: ['Published', 'Superseded'] }, revision: { lte: pointer } },
      limit: 2000,
      offset,
    }),
  );
  const { records: pubs } = await zite.publications.findAll({ filters: { business: businessId }, limit: 2000 });
  const publishedAt = new Map(pubs.map(p => [p.revision ?? 0, p.publishedAt ?? null]));
  return latestByKey(rows, r => r.contentKey ?? '')
    .map(contentDto)
    .filter(c => !c.withdrawn)
    .map(c => ({ ...c, publishedAt: publishedAt.get(c.revision ?? 0) ?? null }));
}

export async function pendingDaily(businessId: string, pointer: number) {
  const drafts = await findAllPaged(offset =>
    zite.dailyResults.findAll({ filters: { business: businessId, state: 'Draft' }, limit: 2000, offset }),
  );
  const stray = await findAllPaged(offset =>
    zite.dailyResults.findAll({
      filters: { business: businessId, state: 'Published', revision: { gt: pointer } },
      limit: 2000,
      offset,
    }),
  );
  return [...drafts, ...stray];
}

export async function pendingContent(businessId: string, pointer: number) {
  const drafts = await findAllPaged(offset =>
    zite.clientContent.findAll({ filters: { business: businessId, state: 'Draft' }, limit: 2000, offset }),
  );
  const stray = await findAllPaged(offset =>
    zite.clientContent.findAll({
      filters: { business: businessId, state: 'Published', revision: { gt: pointer } },
      limit: 2000,
      offset,
    }),
  );
  return [...drafts, ...stray];
}

export async function inChunks<T>(items: T[], size: number, fn: (item: T) => Promise<unknown>) {
  for (let i = 0; i < items.length; i += size) {
    await Promise.all(items.slice(i, i + size).map(fn));
  }
}

export { findAllPaged };
