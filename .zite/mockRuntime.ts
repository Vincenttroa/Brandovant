import { pbkdf2Sync, randomBytes, randomUUID } from 'node:crypto';

type FilterOperator = {
  contains?: unknown;
  not?: unknown;
  in?: unknown[];
  notIn?: unknown[];
  lt?: unknown;
  lte?: unknown;
  gt?: unknown;
  gte?: unknown;
};

type FindAllParams<T> = {
  filters?: Record<string, unknown>;
  sort?: Array<{ field: keyof T & string; direction: 'asc' | 'desc' }>;
  offset?: number;
  limit?: number;
  fields?: Array<keyof T & string>;
};

type FindOneParams<T> = {
  id?: string;
  filters?: Record<string, unknown>;
  fields?: Array<keyof T & string>;
};

type Store = Map<string, Array<Record<string, unknown>>>;

const STORE_KEY = '__BVL_MOCK_DB_STORE__';
const SEEDED_KEY = '__BVL_MOCK_DB_SEEDED__';

function getStore(): Store {
  const g = globalThis as Record<string, unknown>;
  if (!g[STORE_KEY]) {
    g[STORE_KEY] = new Map<string, Array<Record<string, unknown>>>();
  }
  const store = g[STORE_KEY] as Store;
  if (!g[SEEDED_KEY]) {
    g[SEEDED_KEY] = true;
    seedInitialData(store);
  }
  return store;
}

function hashPasswordSync(password: string): string {
  const iterations = 100_000;
  const salt = randomBytes(16);
  const hash = pbkdf2Sync(password, salt, iterations, 32, 'sha256');
  return `pbkdf2_sha256$${iterations}$${salt.toString('base64')}$${hash.toString('base64')}`;
}

function tableRows(store: Store, name: string): Array<Record<string, unknown>> {
  let rows = store.get(name);
  if (!rows) {
    rows = [];
    store.set(name, rows);
  }
  return rows;
}

function seedInitialData(store: Store) {
  const now = new Date();
  const isoDay = (daysAgo: number) => {
    const d = new Date(now);
    d.setUTCDate(d.getUTCDate() - daysAgo);
    return d.toISOString().slice(0, 10);
  };
  const isoTimeAgo = (hoursAgo: number) => {
    return new Date(now.getTime() - hoursAgo * 3600 * 1000).toISOString();
  };

  const bizId = 'biz_solstice_01';
  const adminAcctId = 'acct_admin_01';
  const clientAcctId = 'acct_client_01';
  const camp1Id = 'camp_sales_01';
  const camp2Id = 'camp_leads_02';
  const camp3Id = 'camp_awareness_03';

  tableRows(store, 'Businesses').push({
    id: bizId,
    name: 'Solstice Roastery',
    currency: 'PHP',
    timezone: 'Asia/Manila',
    status: 'Active',
    publishedRevision: 2,
    lastPublishedAt: isoTimeAgo(4),
    attributionNote: '7-day click, 1-day view attribution window across Meta Advantage+ campaigns.',
    internalNotes: 'Q4 holiday roast push; client prefers weekly Friday summaries.',
  });

  tableRows(store, 'Accounts').push(
    {
      id: adminAcctId,
      username: 'admin',
      displayName: 'Brandovant Admin',
      passwordHash: hashPasswordSync('BrandovantAdmin2026!'),
      role: 'Admin',
      active: true,
      sessionVersion: 0,
      lastLoginAt: isoTimeAgo(2),
      passwordChangedAt: isoTimeAgo(240),
    },
    {
      id: clientAcctId,
      username: 'solstice',
      displayName: 'Solstice Roastery',
      passwordHash: hashPasswordSync('SolsticeClient2026!'),
      role: 'Client',
      business: bizId,
      active: true,
      sessionVersion: 0,
      lastLoginAt: isoTimeAgo(18),
      passwordChangedAt: isoTimeAgo(240),
    },
  );

  tableRows(store, 'Campaigns').push(
    {
      id: camp1Id,
      name: 'Holiday Espresso — Conversions',
      business: bizId,
      metaCampaignId: '1202148893012101',
      platform: 'Facebook & Instagram',
      metaObjective: 'Outcome Sales',
      outcomeCategory: 'sales',
      primaryResultMetric: 'purchases',
      attributionSetting: '7-day click / 1-day view',
      status: 'Active',
    },
    {
      id: camp2Id,
      name: 'Wholesale Cold Brew — Lead Gen',
      business: bizId,
      metaCampaignId: '1202148893012102',
      platform: 'Facebook',
      metaObjective: 'Outcome Leads',
      outcomeCategory: 'leads',
      primaryResultMetric: 'leads',
      attributionSetting: '7-day click',
      status: 'Active',
    },
    {
      id: camp3Id,
      name: 'Roast Story Reels — Awareness',
      business: bizId,
      metaCampaignId: '1202148893012103',
      platform: 'Instagram',
      metaObjective: 'Outcome Awareness',
      outcomeCategory: 'awareness',
      primaryResultMetric: 'impressions',
      attributionSetting: '1-day view',
      status: 'Active',
    },
  );

  const dailyRows = tableRows(store, 'DailyResults');
  for (let d = 34; d >= 1; d--) {
    const reportDate = isoDay(d);
    const wave = 1 + 0.18 * Math.sin(d * 0.45);
    const rev = d > 14 ? 1 : 2;

    const spend1 = Math.round(1850 * wave * 100) / 100;
    const purchases1 = Math.max(4, Math.round(14 * wave));
    const purchaseValue1 = Math.round(purchases1 * 645 * (1 + (d % 3) * 0.05) * 100) / 100;
    dailyRows.push({
      id: `dr_${camp1Id}_${d}`,
      recordKey: `${camp1Id}|${reportDate}`,
      business: bizId,
      campaign: camp1Id,
      reportDate,
      state: 'Published',
      revision: rev,
      spend: spend1,
      impressions: Math.round(28400 * wave),
      dailyReach: Math.round(19200 * wave),
      linkClicks: Math.round(620 * wave),
      landingPageViews: Math.round(490 * wave),
      purchases: purchases1,
      purchaseValue: purchaseValue1,
      leads: 0,
      messagingConversations: 2,
      postEngagements: Math.round(910 * wave),
      videoViews3s: Math.round(4100 * wave),
      thruPlays: Math.round(1350 * wave),
      source: 'Meta Ads CSV',
      editedBy: 'admin',
    });

    const spend2 = Math.round(920 * wave * 100) / 100;
    const leads2 = Math.max(2, Math.round(9 * wave));
    dailyRows.push({
      id: `dr_${camp2Id}_${d}`,
      recordKey: `${camp2Id}|${reportDate}`,
      business: bizId,
      campaign: camp2Id,
      reportDate,
      state: 'Published',
      revision: rev,
      spend: spend2,
      impressions: Math.round(15100 * wave),
      dailyReach: Math.round(11400 * wave),
      linkClicks: Math.round(310 * wave),
      landingPageViews: Math.round(255 * wave),
      purchases: 0,
      purchaseValue: 0,
      leads: leads2,
      messagingConversations: Math.round(4 * wave),
      postEngagements: Math.round(380 * wave),
      videoViews3s: 0,
      thruPlays: 0,
      source: 'Meta Ads CSV',
      editedBy: 'admin',
    });

    const spend3 = Math.round(540 * wave * 100) / 100;
    dailyRows.push({
      id: `dr_${camp3Id}_${d}`,
      recordKey: `${camp3Id}|${reportDate}`,
      business: bizId,
      campaign: camp3Id,
      reportDate,
      state: 'Published',
      revision: rev,
      spend: spend3,
      impressions: Math.round(42000 * wave),
      dailyReach: Math.round(31500 * wave),
      linkClicks: Math.round(240 * wave),
      landingPageViews: Math.round(170 * wave),
      purchases: 0,
      purchaseValue: 0,
      leads: 0,
      messagingConversations: 0,
      postEngagements: Math.round(1820 * wave),
      videoViews3s: Math.round(14500 * wave),
      thruPlays: Math.round(5200 * wave),
      source: 'Meta Ads CSV',
      editedBy: 'admin',
    });
  }

  // Add 1 pending draft row for today so Review & Publish has an actionable draft
  const todayStr = isoDay(0);
  dailyRows.push({
    id: `dr_${camp1Id}_draft_0`,
    recordKey: `${camp1Id}|${todayStr}`,
    business: bizId,
    campaign: camp1Id,
    reportDate: todayStr,
    state: 'Draft',
    spend: 2140.5,
    impressions: 31200,
    dailyReach: 22100,
    linkClicks: 685,
    landingPageViews: 540,
    purchases: 17,
    purchaseValue: 11220,
    leads: 0,
    messagingConversations: 3,
    postEngagements: 1020,
    videoViews3s: 4500,
    thruPlays: 1490,
    source: 'Manual entry',
    editedBy: 'admin',
  });

  tableRows(store, 'ClientContent').push(
    {
      id: 'cc_note_1',
      title: 'Holiday Espresso Creative Refresh',
      kind: 'note',
      contentKey: 'note:holiday-refresh',
      business: bizId,
      campaign: camp1Id,
      state: 'Published',
      revision: 2,
      withdrawn: false,
      body: 'Rotated in three new UGC pour-over Reels this week. CTR improved by 18% while holding cost per purchase steady under PHP 140.',
      metric: '',
      value: null,
      value2: null,
      scopeStart: '',
      scopeEnd: '',
      editedBy: 'admin',
      updatedAt: isoTimeAgo(4),
    },
    {
      id: 'cc_target_1',
      title: 'Target ROAS',
      kind: 'target',
      contentKey: `target:${camp1Id}:roas`,
      business: bizId,
      campaign: camp1Id,
      state: 'Published',
      revision: 2,
      withdrawn: false,
      body: '',
      metric: 'roas',
      value: 4.5,
      value2: null,
      scopeStart: '',
      scopeEnd: '',
      editedBy: 'admin',
      updatedAt: isoTimeAgo(4),
    },
    {
      id: 'cc_target_2',
      title: 'Target Cost per Lead',
      kind: 'target',
      contentKey: `target:${camp2Id}:costPerLead`,
      business: bizId,
      campaign: camp2Id,
      state: 'Published',
      revision: 2,
      withdrawn: false,
      body: '',
      metric: 'costPerLead',
      value: 115,
      value2: null,
      scopeStart: '',
      scopeEnd: '',
      editedBy: 'admin',
      updatedAt: isoTimeAgo(4),
    },
    {
      id: 'cc_reach_1',
      title: '30-Day Deduplicated Reach',
      kind: 'reach_summary',
      contentKey: `reach:all:${isoDay(30)}:${isoDay(1)}`,
      business: bizId,
      campaign: null,
      state: 'Published',
      revision: 2,
      withdrawn: false,
      body: 'Verified deduplicated account reach from Meta Ads Manager.',
      metric: 'reach',
      value: 412800,
      value2: 2.38,
      scopeStart: isoDay(30),
      scopeEnd: isoDay(1),
      editedBy: 'admin',
      updatedAt: isoTimeAgo(4),
    },
  );

  tableRows(store, 'Publications').push(
    {
      id: 'pub_2',
      label: 'Latest 14-day performance update',
      business: bizId,
      revision: 2,
      publishedBy: 'admin',
      recordCount: 46,
      publishedAt: isoTimeAgo(4),
    },
    {
      id: 'pub_1',
      label: 'Initial baseline import',
      business: bizId,
      revision: 1,
      publishedBy: 'admin',
      recordCount: 60,
      publishedAt: isoTimeAgo(336),
    },
  );

  tableRows(store, 'ChangeHistory').push(
    {
      id: 'ch_1',
      summary: 'Published revision 2: 42 daily row(s), 4 note/target item(s)',
      admin: 'admin',
      action: 'publish',
      entity: 'Publication',
      affectedRecords: `${camp1Id}|${isoDay(1)}`,
      businessName: 'Solstice Roastery',
      revision: 2,
      at: isoTimeAgo(4),
    },
    {
      id: 'ch_2',
      summary: 'Saved 1 daily draft row(s) via Manual entry',
      admin: 'admin',
      action: 'draft',
      entity: 'Daily Results',
      affectedRecords: `${camp1Id}|${todayStr}`,
      businessName: 'Solstice Roastery',
      revision: null,
      at: isoTimeAgo(1),
    },
  );

  const convId = 'conv_1';
  tableRows(store, 'Conversations').push({
    id: convId,
    subject: 'Scaling Holiday Espresso budget for weekend promo',
    business: bizId,
    category: 'inquiry',
    status: 'Open',
    lastMessageAt: isoTimeAgo(3),
    unreadByAdmin: false,
    unreadByClient: true,
  });

  tableRows(store, 'Messages').push(
    {
      id: 'msg_1',
      conversation: convId,
      authorRole: 'Client',
      authorName: 'Solstice Roastery',
      body: 'Hi team! Should we bump the Holiday Espresso daily budget by 20% ahead of Friday payday?',
      sentAt: isoTimeAgo(6),
    },
    {
      id: 'msg_2',
      conversation: convId,
      authorRole: 'Admin',
      authorName: 'Brandovant Lab',
      body: 'Yes—ROAS has held above 4.8x all week. You can also test the 20% budget increase inside the ROAS & Budget simulators before we apply it in Ads Manager.',
      sentAt: isoTimeAgo(3),
    },
  );

  tableRows(store, 'HelpArticles').push(
    {
      id: 'help_1',
      title: 'How period comparisons and attribution work',
      category: 'Reporting',
      body: 'All metrics reflect published Meta Ads daily exports. Use the Compare page to benchmark any two date ranges side-by-side across spend, ROAS, CPA, and conversion volume.',
      language: 'all',
      sortOrder: 1,
      visible: true,
    },
    {
      id: 'help_2',
      title: 'Using the What-If Simulators safely',
      category: 'Simulators',
      body: 'Simulators run completely inside your current browser tab. Nothing you type into Budget, ROAS, Leads, Forecast, Pricing, or Inventory is stored or transmitted.',
      language: 'all',
      sortOrder: 2,
      visible: true,
    },
  );

  tableRows(store, 'AppSettings').push(
    { id: 'set_1', key: 'supportContactName', value: 'Brandovant Lab Account Desk' },
    { id: 'set_2', key: 'supportContactDetails', value: 'support@brandovantlab.example' },
    { id: 'set_3', key: 'organizationDetails', value: 'Brandovant Lab Performance Marketing' },
    { id: 'set_4', key: 'policyContact', value: 'privacy@brandovantlab.example' },
    { id: 'set_5', key: 'welcomeMessage', value: 'Welcome to your private Brandovant Lab reporting workspace.' },
  );
}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function matchesScalar(fieldVal: unknown, target: unknown): boolean {
  if (Array.isArray(fieldVal)) {
    return fieldVal.includes(target);
  }
  return fieldVal === target;
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a ?? '').localeCompare(String(b ?? ''));
}

function matchesFilters(row: Record<string, unknown>, filters?: Record<string, unknown>): boolean {
  if (!filters) return true;
  for (const [key, cond] of Object.entries(filters)) {
    if (cond === undefined) continue;
    const val = row[key];
    if (isPlainObject(cond)) {
      const op = cond as FilterOperator;
      if ('contains' in op && op.contains !== undefined) {
        if (!String(val ?? '').toLowerCase().includes(String(op.contains).toLowerCase())) return false;
      }
      if ('not' in op && op.not !== undefined) {
        if (op.not === null) {
          if (val === null || val === undefined || val === '') return false;
        } else if (matchesScalar(val, op.not)) {
          return false;
        }
      }
      if ('in' in op && Array.isArray(op.in)) {
        if (op.in.length === 0) return false;
        const matched = op.in.some(item => matchesScalar(val, item));
        if (!matched) return false;
      }
      if ('notIn' in op && Array.isArray(op.notIn)) {
        if (op.notIn.length > 0 && op.notIn.some(item => matchesScalar(val, item))) return false;
      }
      if ('lt' in op && op.lt !== undefined) {
        if (val == null || compareValues(val, op.lt) >= 0) return false;
      }
      if ('lte' in op && op.lte !== undefined) {
        if (val == null || compareValues(val, op.lte) > 0) return false;
      }
      if ('gt' in op && op.gt !== undefined) {
        if (val == null || compareValues(val, op.gt) <= 0) return false;
      }
      if ('gte' in op && op.gte !== undefined) {
        if (val == null || compareValues(val, op.gte) < 0) return false;
      }
    } else {
      if (!matchesScalar(val, cond)) return false;
    }
  }
  return true;
}

function hasUndefinedSelector(params?: FindOneParams<Record<string, unknown>>): boolean {
  if (!params) return false;
  const { filters } = params;
  if (isPlainObject(filters)) {
    for (const value of Object.values(filters)) {
      if (value === undefined) return true;
      if (isPlainObject(value)) {
        for (const opVal of Object.values(value)) {
          if (opVal === undefined) return true;
        }
      }
    }
  }
  const wroteId = Object.prototype.hasOwnProperty.call(params, 'id');
  const hasFilters = isPlainObject(filters) && Object.keys(filters).length > 0;
  if (wroteId && params.id === undefined && !hasFilters) return true;
  return false;
}

function projectFields<T>(row: Record<string, unknown>, fields?: string[]): T {
  if (!fields || fields.length === 0) return structuredClone(row) as T;
  const out: Record<string, unknown> = { id: row.id };
  for (const f of fields) out[f] = structuredClone(row[f]);
  return out as T;
}

function applyAutoFields(tableName: string, record: Record<string, unknown>, isCreate: boolean) {
  const now = new Date().toISOString();
  if (isCreate) {
    if (tableName === 'Publications' && !record.publishedAt) record.publishedAt = now;
    if (tableName === 'ChangeHistory' && !record.at) record.at = now;
    if (tableName === 'Messages' && !record.sentAt) record.sentAt = now;
  }
  if (tableName === 'ClientContent') record.updatedAt = now;
}

export function createTableClient<T extends { id: string }, TInput = Partial<T>>(tableName: string) {
  return {
    findAll: async (params?: FindAllParams<T>): Promise<{ records: T[]; hasMore: boolean }> => {
      const store = getStore();
      const rows = tableRows(store, tableName);
      let matched = rows.filter(r => matchesFilters(r, params?.filters));
      if (params?.sort?.length) {
        matched = [...matched].sort((a, b) => {
          for (const s of params.sort!) {
            const cmp = compareValues(a[s.field], b[s.field]);
            if (cmp !== 0) return s.direction === 'desc' ? -cmp : cmp;
          }
          return 0;
        });
      }
      const offset = Math.max(0, params?.offset ?? 0);
      const limit = Math.min(2000, Math.max(1, params?.limit ?? 500));
      const slice = matched.slice(offset, offset + limit);
      const hasMore = offset + slice.length < matched.length;
      return {
        records: slice.map(r => projectFields<T>(r, params?.fields)),
        hasMore,
      };
    },

    findOne: async (params?: FindOneParams<T>): Promise<T | undefined> => {
      if (hasUndefinedSelector(params as FindOneParams<Record<string, unknown>>)) return undefined;
      const store = getStore();
      const rows = tableRows(store, tableName);
      const found = rows.find(r => {
        if (params?.id !== undefined && r.id !== params.id) return false;
        return matchesFilters(r, params?.filters);
      });
      return found ? projectFields<T>(found, params?.fields) : undefined;
    },

    create: async (params: { record: Partial<TInput> | Record<string, unknown> }): Promise<T> => {
      const store = getStore();
      const rows = tableRows(store, tableName);
      const row: Record<string, unknown> = { ...structuredClone(params.record as Record<string, unknown>), id: randomUUID() };
      applyAutoFields(tableName, row, true);
      rows.push(row);
      return structuredClone(row) as T;
    },

    update: async (params: { id: string; record: Partial<TInput> | Record<string, unknown> }): Promise<{ id: string; fields: Partial<T> }> => {
      const store = getStore();
      const rows = tableRows(store, tableName);
      const row = rows.find(r => r.id === params.id);
      if (!row) throw new Error(`Record ${params.id} not found in ${tableName}`);
      Object.assign(row, structuredClone(params.record as Record<string, unknown>));
      applyAutoFields(tableName, row, false);
      return { id: params.id, fields: structuredClone(params.record as Partial<T>) };
    },

    delete: async (params: { id: string }): Promise<{ success: true; id: string }> => {
      const store = getStore();
      const rows = tableRows(store, tableName);
      const idx = rows.findIndex(r => r.id === params.id);
      if (idx !== -1) rows.splice(idx, 1);
      return { success: true, id: params.id };
    },

    bulkCreate: async (params: { records: Array<Partial<TInput> | Record<string, unknown>>; matchOn?: Array<keyof T & string> }): Promise<{ success: boolean; records: T[] }> => {
      const store = getStore();
      const rows = tableRows(store, tableName);
      const out: T[] = [];
      for (const rec of params.records) {
        const clone = structuredClone(rec as Record<string, unknown>);
        let existing: Record<string, unknown> | undefined;
        if (params.matchOn?.length) {
          existing = rows.find(r => params.matchOn!.every(k => r[k] === clone[k]));
        }
        if (existing) {
          Object.assign(existing, clone);
          applyAutoFields(tableName, existing, false);
          out.push(structuredClone(existing) as T);
        } else {
          const row: Record<string, unknown> = { ...clone, id: randomUUID() };
          applyAutoFields(tableName, row, true);
          rows.push(row);
          out.push(structuredClone(row) as T);
        }
      }
      return { success: true, records: out };
    },
  };
}

export function createSqlClient() {
  return async () => ({ rows: [], columns: [], rowCount: 0, truncated: false });
}

export function createAuthClient<U>() {
  return {
    findAllUsers: async (): Promise<{ records: U[]; hasMore: boolean }> => ({ records: [], hasMore: false }),
    updateUserProfile: async () => ({ success: true }),
  };
}
