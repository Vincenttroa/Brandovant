import { z } from 'zod';
import { publicFn, ZiteError } from 'zitejs/start';
import { zite } from 'zitejs/db';
import { first, requireUser, type SessionUser } from './auth.server';
import { translateToEnglish, TranslationCreditsError } from './translation.server';

const MAX_BYTES = 2 * 1024 * 1024;
const CHUNK = 400_000;
const TYPES: Record<string, { mime: string; check: (b: Uint8Array) => boolean }> = {
  png: { mime: 'image/png', check: b => b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 },
  jpg: { mime: 'image/jpeg', check: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  jpeg: { mime: 'image/jpeg', check: b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff },
  gif: { mime: 'image/gif', check: b => b[0] === 0x47 && b[1] === 0x49 && b[2] === 0x46 },
  webp: { mime: 'image/webp', check: b => b[0] === 0x52 && b[1] === 0x49 && b[8] === 0x57 && b[9] === 0x45 },
  pdf: { mime: 'application/pdf', check: b => b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46 },
  xlsx: {
    mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    check: b => b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04,
  },
};

const attachmentSchema = z.object({ filename: z.string().min(1).max(200), data: z.string().max(3_000_000) });

function decode(b64: string) {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function validateAttachment(a: z.infer<typeof attachmentSchema>) {
  const safeName = a.filename.replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').replace(/^\.+/, '').slice(0, 150) || 'file';
  const ext = safeName.split('.').pop()?.toLowerCase() ?? '';
  const type = TYPES[ext];
  if (!type) throw new ZiteError('BAD_REQUEST', `"${safeName}" is not an allowed file type (images, PDF or .xlsx).`);
  let bytes: Uint8Array;
  try {
    bytes = decode(a.data);
  } catch {
    throw new ZiteError('BAD_REQUEST', `"${safeName}" could not be read.`);
  }
  if (bytes.length === 0 || bytes.length > MAX_BYTES) throw new ZiteError('BAD_REQUEST', `"${safeName}" must be under 2 MB.`);
  if (!type.check(bytes)) throw new ZiteError('BAD_REQUEST', `"${safeName}" does not match its file type.`);
  if (ext === 'xlsx') {
    const text = new TextDecoder('latin1').decode(bytes);
    if (text.includes('vbaProject') || text.includes('macrosheets')) throw new ZiteError('BAD_REQUEST', 'Spreadsheets with macros are not accepted.');
  }
  return { filename: safeName, mime: type.mime, size: bytes.length, data: a.data };
}

async function storeAttachments(messageId: string, businessId: string, files: ReturnType<typeof validateAttachment>[]) {
  for (const f of files) {
    const chunks = Math.ceil(f.data.length / CHUNK);
    const att = await zite.attachments.create({
      record: { filename: f.filename, message: messageId, business: businessId, mimeType: f.mime, size: f.size, chunkCount: chunks },
    });
    const records = Array.from({ length: chunks }, (_, i) => ({
      chunkKey: `${att.id}:${i}`,
      attachment: att.id,
      index: i,
      data: f.data.slice(i * CHUNK, (i + 1) * CHUNK),
    }));
    for (const r of records) await zite.attachmentChunks.create({ record: r });
  }
}

async function loadConversationFor(user: SessionUser, id: string) {
  const conv = await zite.conversations.findOne({ id });
  if (!conv) throw new ZiteError('NOT_FOUND', 'Conversation not found.');
  if (user.role === 'Client' && first(conv.business) !== user.businessId) throw new ZiteError('NOT_FOUND', 'Conversation not found.');
  return conv;
}

export const listConversations = publicFn({ method: 'GET', description: 'Support conversations visible to the signed-in account' })
  .validator(z.object({ status: z.enum(['all', 'Open', 'Resolved']), businessId: z.string().optional(), search: z.string().max(100).optional(), unreadOnly: z.boolean().optional() }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const filters: Record<string, unknown> = {};
    if (user.role === 'Client') filters.business = user.businessId;
    else if (data.businessId) filters.business = data.businessId;
    if (data.status !== 'all') filters.status = data.status;
    if (data.unreadOnly) filters[user.role === 'Admin' ? 'unreadByAdmin' : 'unreadByClient'] = true;
    const [{ records }, businesses] = await Promise.all([
      zite.conversations.findAll({ filters, sort: [{ field: 'lastMessageAt', direction: 'desc' }], limit: 500 }),
      user.role === 'Admin' ? zite.businesses.findAll({ limit: 2000 }) : Promise.resolve({ records: [] as Array<{ id: string; name?: string }> }),
    ]);
    let list = records.filter(r => user.role === 'Admin' || first(r.business) === user.businessId);
    const q = data.search?.trim().toLowerCase();
    if (q) {
      const { records: hits } = await zite.messages.findAll({ filters: { body: { contains: q } }, limit: 1000 });
      const hitIds = new Set(hits.map(m => first(m.conversation)));
      list = list.filter(c => (c.subject ?? '').toLowerCase().includes(q) || hitIds.has(c.id));
    }
    return list.map(c => ({
      id: c.id,
      subject: c.subject ?? '',
      category: c.category ?? 'inquiry',
      status: c.status ?? 'Open',
      lastMessageAt: c.lastMessageAt ?? null,
      unread: user.role === 'Admin' ? !!c.unreadByAdmin : !!c.unreadByClient,
      businessName: user.role === 'Admin' ? (businesses.records.find(b => b.id === first(c.business))?.name ?? '') : '',
    }));
  });

export const getConversation = publicFn({ method: 'GET', description: 'One support thread with its messages and attachment list' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const conv = await loadConversationFor(user, data.id);
    const [{ records: messages }, business] = await Promise.all([
      zite.messages.findAll({ filters: { conversation: conv.id }, sort: [{ field: 'sentAt', direction: 'asc' }], limit: 1000 }),
      zite.businesses.findOne({ id: first(conv.business) }),
    ]);
    const ids = messages.map(m => m.id);
    const atts = ids.length ? (await zite.attachments.findAll({ filters: { message: { in: ids } }, limit: 2000 })).records : [];
    return {
      id: conv.id,
      subject: conv.subject ?? '',
      category: conv.category ?? 'inquiry',
      status: conv.status ?? 'Open',
      businessName: business?.name ?? '',
      messages: messages.map(m => ({
        id: m.id,
        body: m.body ?? '',
        authorRole: m.authorRole ?? 'Client',
        authorName: m.authorName ?? '',
        sentAt: m.sentAt ?? null,
        attachments: atts
          .filter(a => first(a.message) === m.id)
          .map(a => ({ id: a.id, filename: a.filename ?? 'file', mimeType: a.mimeType ?? '', size: a.size ?? 0 })),
      })),
    };
  });

export const markConversationRead = publicFn({ method: 'POST', description: 'Marks a support thread as read for the signed-in side' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const conv = await loadConversationFor(user, data.id);
    await zite.conversations.update({ id: conv.id, record: user.role === 'Admin' ? { unreadByAdmin: false } : { unreadByClient: false } });
  });

export const createConversation = publicFn({ method: 'POST', description: 'Client: starts a support conversation' })
  .validator(
    z.object({
      subject: z.string().trim().min(1).max(160),
      category: z.enum(['inquiry', 'issue', 'suggestion']),
      body: z.string().trim().min(1).max(8000),
      attachments: z.array(attachmentSchema).max(5),
    }),
  )
  .handler(async ({ data }) => {
    const user = await requireUser();
    if (user.role !== 'Client' || !user.businessId) throw new ZiteError('FORBIDDEN', 'Only client accounts start conversations.');
    const files = data.attachments.map(validateAttachment);
    const now = new Date().toISOString();
    const conv = await zite.conversations.create({
      record: { subject: data.subject, business: user.businessId, category: data.category, status: 'Open', lastMessageAt: now, unreadByAdmin: true, unreadByClient: false },
    });
    const msg = await zite.messages.create({ record: { body: data.body, conversation: conv.id, authorRole: 'Client', authorName: user.displayName } });
    await storeAttachments(msg.id, user.businessId, files);
    return { id: conv.id };
  });

export const replyConversation = publicFn({ method: 'POST', description: 'Adds a reply to a support conversation' })
  .validator(z.object({ id: z.string(), body: z.string().trim().min(1).max(8000), attachments: z.array(attachmentSchema).max(5) }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const conv = await loadConversationFor(user, data.id);
    const files = data.attachments.map(validateAttachment);
    const msg = await zite.messages.create({
      record: { body: data.body, conversation: conv.id, authorRole: user.role, authorName: user.role === 'Admin' ? 'Brandovant Lab' : user.displayName },
    });
    await storeAttachments(msg.id, first(conv.business)!, files);
    await zite.conversations.update({
      id: conv.id,
      record: {
        lastMessageAt: new Date().toISOString(),
        status: user.role === 'Client' ? 'Open' : (conv.status ?? 'Open'),
        unreadByAdmin: user.role === 'Client' ? true : !!conv.unreadByAdmin,
        unreadByClient: user.role === 'Admin' ? true : !!conv.unreadByClient,
      },
    });
  });

export const setConversationStatus = publicFn({ method: 'POST', description: 'Opens or resolves a support conversation' })
  .validator(z.object({ id: z.string(), status: z.enum(['Open', 'Resolved']) }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const conv = await loadConversationFor(user, data.id);
    await zite.conversations.update({ id: conv.id, record: { status: data.status } });
  });

/** Returns file bytes only after checking the caller may see the conversation. There is no public URL. */
export const downloadAttachment = publicFn({ method: 'GET', description: 'Returns a private support attachment to an authorized account' })
  .validator(z.object({ id: z.string() }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const att = await zite.attachments.findOne({ id: data.id });
    if (!att) throw new ZiteError('NOT_FOUND', 'File not found.');
    if (user.role === 'Client' && first(att.business) !== user.businessId) throw new ZiteError('NOT_FOUND', 'File not found.');
    const { records } = await zite.attachmentChunks.findAll({ filters: { attachment: att.id }, sort: [{ field: 'index', direction: 'asc' }], limit: 100 });
    return { filename: att.filename ?? 'file', mimeType: att.mimeType ?? 'application/octet-stream', data: records.map(r => r.data ?? '').join('') };
  });


/** Translates just one authorized message; the original and its attachments are unchanged. */
export const translateMessage = publicFn({ method: 'POST', description: 'Translates an authorized support message into English on request' })
  .validator(z.object({ messageId: z.string().min(1).max(120) }))
  .handler(async ({ data }) => {
    const user = await requireUser();
    const message = await zite.messages.findOne({ id: data.messageId });
    const conversationId = first(message?.conversation);
    if (!message || !conversationId) throw new ZiteError('NOT_FOUND', 'Message not found.');
    await loadConversationFor(user, conversationId);
    if (!message.body?.trim()) throw new ZiteError('BAD_REQUEST', 'This message has no text to translate.');
    try {
      return await translateToEnglish(message.body);
    } catch (error) {
      if (error instanceof TranslationCreditsError) throw new ZiteError('RATE_LIMITED', user.role === 'Admin'
        ? 'Add API credits to the connected OpenAI account to enable English message translation.'
        : 'Message translation is temporarily unavailable. Please contact Brandovant Lab.');
      throw error;
    }
  });
