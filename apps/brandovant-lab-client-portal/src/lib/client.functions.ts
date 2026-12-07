import { z } from 'zod';
import { publicFn } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { first, requireClient } from './auth.server';
import { publishedContent, publishedDaily } from './reporting.server';

const DATE = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** Business info and published campaign list for the signed-in client. Ownership comes from the session only. */
export const clientMeta = publicFn({ method: 'GET', description: "Client: their business's reporting settings and campaigns" }).handler(async () => {
  const user = await requireClient();
  const business = await zite.businesses.findOne({ id: user.businessId });
  const pointer = business?.publishedRevision ?? 0;
  const [{ records: campaigns }, content] = await Promise.all([
    zite.campaigns.findAll({ filters: { business: user.businessId }, limit: 2000, sort: [{ field: 'name', direction: 'asc' }] }),
    publishedContent(user.businessId, pointer),
  ]);
  // Coverage: first and last published reporting date.
  const all = pointer > 0 ? await publishedDaily(user.businessId, pointer, '1900-01-01', '2999-12-31') : [];
  const dates = all.map(r => r.date).sort();
  const withData = new Set(all.map(r => r.campaignId));
  return {
    business: {
      name: business?.name ?? '',
      currency: business?.currency || 'PHP',
      timezone: business?.timezone || 'Asia/Manila',
      attributionNote: business?.attributionNote ?? '',
      lastPublishedAt: business?.lastPublishedAt ?? null,
      revision: pointer,
    },
    campaigns: campaigns
      .filter(c => withData.has(c.id) || content.some(x => x.campaignId === c.id))
      .map(c => ({
        id: c.id,
        name: c.name ?? '',
        platform: c.platform ?? '',
        metaObjective: c.metaObjective ?? '',
        outcomeCategory: c.outcomeCategory ?? 'sales',
        primaryResultMetric: c.primaryResultMetric ?? '',
        attributionSetting: c.attributionSetting ?? '',
        archived: c.status === 'Archived',
      })),
    coverage: { first: dates[0] ?? null, last: dates[dates.length - 1] ?? null },
    content,
  };
});

/** Published daily rows for the client's own business within a date range. */
export const clientDaily = publicFn({ method: 'GET', description: "Client: published daily results for their business in a date range" })
  .validator(z.object({ start: DATE, end: DATE }))
  .handler(async ({ data }) => {
    const user = await requireClient();
    const business = await zite.businesses.findOne({ id: user.businessId });
    const rows = await publishedDaily(user.businessId, business?.publishedRevision ?? 0, data.start, data.end);
    return rows.map(r => ({ campaignId: r.campaignId, date: r.date, ...r.values }));
  });

export const clientUnreadCount = publicFn({ method: 'GET', description: 'Client: number of conversations with unread replies' }).handler(async () => {
  const user = await requireClient();
  const { records } = await zite.conversations.findAll({ filters: { business: user.businessId, unreadByClient: true }, limit: 200 });
  return records.filter(r => first(r.business) === user.businessId).length;
});
