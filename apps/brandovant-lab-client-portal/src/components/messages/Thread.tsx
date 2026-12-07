import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Download, Eye, FileText, Languages, Loader2, Paperclip, Send, X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Textarea } from '@project/components/ui/textarea';
import { Badge } from '@project/components/ui/badge';
import { Dialog, DialogContent, DialogTitle } from '@project/components/ui/dialog';
import { cn } from '@project/components/lib/utils';
import { useI18n, type DictKey } from '../../i18n';
import { downloadAttachment, getConversation, markConversationRead, replyConversation, setConversationStatus, translateMessage } from '../../lib/messages.functions';
import { fmtDateTime } from '../../lib/format';

export const ALLOWED = ['png', 'jpg', 'jpeg', 'gif', 'webp', 'pdf', 'xlsx'];
export const MAX_BYTES = 2 * 1024 * 1024;

export async function toPayload(files: File[]) {
  return Promise.all(
    files.map(
      f =>
        new Promise<{ filename: string; data: string }>((resolve, reject) => {
          const r = new FileReader();
          r.onload = () => resolve({ filename: f.name, data: String(r.result).split(',')[1] ?? '' });
          r.onerror = () => reject(new Error('read failed'));
          r.readAsDataURL(f);
        }),
    ),
  );
}

export function AttachmentPicker({ files, onChange }: { files: File[]; onChange: (f: File[]) => void }) {
  const { t } = useI18n();
  const ref = useRef<HTMLInputElement>(null);
  const add = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const f of Array.from(list)) {
      const ext = f.name.split('.').pop()?.toLowerCase() ?? '';
      if (!ALLOWED.includes(ext)) { toast.error(`${f.name}: ${t('msgFileType')}`); continue; }
      if (f.size > MAX_BYTES) { toast.error(`${f.name}: ${t('msgFileSize')}`); continue; }
      if (next.length >= 5) { toast.error(t('msgTooMany')); break; }
      next.push(f);
    }
    onChange(next);
    if (ref.current) ref.current.value = '';
  };
  return (
    <div className="space-y-2">
      <input ref={ref} type="file" multiple hidden accept=".png,.jpg,.jpeg,.gif,.webp,.pdf,.xlsx" onChange={e => add(e.target.files)} />
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="outline" size="sm" onClick={() => ref.current?.click()}><Paperclip className="h-4 w-4" />{t('msgAttach')}</Button>
        <span className="text-xs text-muted-foreground">{t('msgAttachHint')}</span>
      </div>
      {files.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <li key={i} className="flex items-center gap-1 rounded-md border bg-muted px-2 py-1 text-xs">
              <FileText className="h-3.5 w-3.5" /><span className="max-w-[160px] truncate" dir="auto">{f.name}</span>
              <button type="button" aria-label="Remove" onClick={() => onChange(files.filter((_, j) => j !== i))}><X className="h-3.5 w-3.5" /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function b64ToBlob(data: string, type: string) {
  const bin = atob(data);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type });
}

function AttachmentChip({ att }: { att: { id: string; filename: string; mimeType: string; size: number } }) {
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const isImage = att.mimeType.startsWith('image/');
  const fetchBlob = async () => {
    const file = await downloadAttachment({ data: { id: att.id } });
    return b64ToBlob(file.data, file.mimeType);
  };
  const run = async (mode: 'download' | 'preview') => {
    setBusy(true);
    try {
      const blob = await fetchBlob();
      const url = URL.createObjectURL(blob);
      if (mode === 'preview') setPreview(url);
      else {
        const a = document.createElement('a');
        a.href = url;
        a.download = att.filename;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 2000);
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Download failed');
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="inline-flex min-w-0 max-w-full items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs">
      <FileText className="h-3.5 w-3.5" />
      <span className="min-w-0 max-w-[180px] truncate" dir="auto">{att.filename}</span>
      <span className="text-muted-foreground">({Math.ceil(att.size / 1024)} KB)</span>
      {isImage && <button className="p-0.5" aria-label={`Preview ${att.filename}`} onClick={() => run('preview')} disabled={busy}><Eye className="h-3.5 w-3.5" /></button>}
      <button className="p-0.5" aria-label={`Download ${att.filename}`} onClick={() => run('download')} disabled={busy}>{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}</button>
      <Dialog open={!!preview} onOpenChange={o => { if (!o && preview) { URL.revokeObjectURL(preview); setPreview(null); } }}>
        <DialogContent className="max-w-3xl">
          <DialogTitle className="truncate">{att.filename}</DialogTitle>
          {preview && <img src={preview} alt={att.filename} className="max-h-[70vh] w-full object-contain" />}
        </DialogContent>
      </Dialog>
    </span>
  );
}

type ThreadMessage = Awaited<ReturnType<typeof getConversation>>['messages'][number];

function MessageBubble({ message: m, role }: { message: ThreadMessage; role: 'Admin' | 'Client' }) {
  const { t, locale } = useI18n();
  const mine = m.authorRole === role;
  const [visible, setVisible] = useState(false);
  const lastTap = useRef(0);
  const gesture = useRef<{ x: number; y: number; at: number } | null>(null);
  const lastTrigger = useRef(0);
  const translation = useQuery({
    queryKey: ['conversations', 'translation', m.id],
    queryFn: () => translateMessage({ data: { messageId: m.id } }),
    enabled: false, staleTime: Infinity, retry: false,
  });
  const translate = async () => {
    const now = Date.now();
    if (now - lastTrigger.current < 450 || translation.isFetching || !m.body.trim()) return;
    lastTrigger.current = now;
    if (translation.data) { setVisible(value => !value); return; }
    try {
      await translation.refetch({ throwOnError: true });
      setVisible(true);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('translationFailed'));
    }
  };
  return <li className={cn('flex min-w-0', mine ? 'justify-end' : 'justify-start')}>
    <div className={cn('min-w-0 max-w-[90%] rounded-xl p-3 text-sm sm:max-w-[85%]', mine ? 'bg-foreground text-background' : 'border bg-card')}>
      <div className="mb-1 flex min-w-0 items-start gap-2">
        <p className={cn('min-w-0 flex-1 break-words text-[10px] font-semibold', mine ? 'opacity-70' : 'text-muted-foreground')}>
          {m.authorRole === 'Admin' ? t('msgTeam') : role === 'Client' ? t('msgYou') : m.authorName} · {fmtDateTime(m.sentAt, locale, Intl.DateTimeFormat().resolvedOptions().timeZone)}
        </p>
        {m.body.trim() && <button type="button" className="shrink-0 rounded p-1 opacity-70 transition-opacity hover:opacity-100" disabled={translation.isFetching} aria-label={visible ? t('hideTranslation') : t('translateEnglish')} title={t('translateEnglish')} onClick={() => { void translate(); }}>
          {translation.isFetching ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Languages className="h-3.5 w-3.5" />}
        </button>}
      </div>
      <p className="whitespace-pre-wrap break-words [overflow-wrap:anywhere]" dir="auto" style={{ touchAction: 'manipulation' }} onDoubleClick={() => { void translate(); }} onTouchStart={event => {
        const point = event.touches.length === 1 ? event.touches[0] : undefined;
        gesture.current = point ? { x: point.clientX, y: point.clientY, at: Date.now() } : null;
      }} onTouchEnd={event => {
        const point = event.changedTouches[0];
        const start = gesture.current;
        const now = Date.now();
        if (!start || !point || now - start.at > 350 || Math.abs(point.clientX - start.x) > 12 || Math.abs(point.clientY - start.y) > 12) { lastTap.current = 0; return; }
        if (now - lastTap.current < 320) { lastTap.current = 0; void translate(); } else lastTap.current = now;
      }}>{m.body}</p>
      {translation.isFetching && <p role="status" className="mt-2 text-[10px] opacity-70">{t('translatingMessage')}</p>}
      {visible && translation.data && <div className="mt-3 border-t border-current/20 pt-2" role="status" aria-live="polite">
        <p className="mb-1 text-[10px] font-semibold opacity-70">{translation.data.alreadyEnglish ? t('alreadyEnglish') : t('englishTranslation')}</p>
        {!translation.data.alreadyEnglish && <p className="whitespace-pre-wrap break-words" lang="en" dir="ltr">{translation.data.translation}</p>}
      </div>}
      {m.attachments.length > 0 && <div className="mt-2 flex min-w-0 flex-wrap gap-1.5 text-foreground">{m.attachments.map(a => <AttachmentChip key={a.id} att={a} />)}</div>}
    </div>
  </li>;
}

export function Thread({ id, role }: { id: string; role: 'Admin' | 'Client' }) {
  const { t, locale } = useI18n();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['conversations', 'detail', id], queryFn: () => getConversation({ data: { id } }) });
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  useEffect(() => {
    markConversationRead({ data: { id } }).then(() => qc.invalidateQueries({ queryKey: ['conversations'], exact: false, refetchType: 'none' }));
  }, [id, q.data?.messages.length, qc]);
  const reply = useMutation({
    mutationFn: async () => replyConversation({ data: { id, body, attachments: await toPayload(files) } }),
    onSuccess: async () => {
      setBody('');
      setFiles([]);
      toast.success(t('msgSent'));
      await qc.invalidateQueries({ queryKey: ['conversations'] });
    },
    onError: e => toast.error(e.message),
  });
  const status = useMutation({
    mutationFn: (s: 'Open' | 'Resolved') => setConversationStatus({ data: { id, status: s } }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['conversations'] }),
    onError: e => toast.error(e.message),
  });
  if (q.isLoading) return <div className="p-8"><Loader2 className="h-5 w-5 animate-spin" /></div>;
  if (!q.data) return <p className="p-8 text-muted-foreground">{t('notFound')}</p>;
  const c = q.data;
  return (
    <div className="flex h-full min-w-0 flex-col">
      <div className="flex flex-wrap items-start justify-between gap-2 border-b p-4">
        <div>
          <h2 className="font-semibold" dir="auto">{c.subject}</h2>
          <div className="mt-1 flex flex-wrap gap-1.5">
            {role === 'Admin' && <Badge variant="outline" dir="auto">{c.businessName}</Badge>}
            <Badge variant="secondary">{t(`cat_${c.category}` as DictKey)}</Badge>
            <Badge variant={c.status === 'Open' ? 'default' : 'outline'}>{c.status === 'Open' ? t('msgOpen') : t('msgResolved')}</Badge>
          </div>
        </div>
        <Button variant="outline" size="sm" disabled={status.isPending} onClick={() => status.mutate(c.status === 'Open' ? 'Resolved' : 'Open')}>
          {c.status === 'Open' ? t('msgMarkResolved') : t('msgReopen')}
        </Button>
      </div>
      <p className="border-b px-4 py-2 text-[10px] text-muted-foreground">{t('translationHint')} {t('translationNotice')}</p>
      <ol className="min-w-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
        {c.messages.map(m => <MessageBubble key={m.id} message={m} role={role} />)}      </ol>
      <form
        className="space-y-2 border-t p-4"
        onSubmit={e => {
          e.preventDefault();
          if (body.trim()) reply.mutate();
        }}
      >
        <Textarea value={body} onChange={e => setBody(e.target.value)} placeholder={t('msgReply')} aria-label={t('msgReply')} rows={3} maxLength={8000} dir="auto" />
        <div className="flex flex-wrap items-start justify-between gap-2">
          <AttachmentPicker files={files} onChange={setFiles} />
          <Button type="submit" disabled={!body.trim() || reply.isPending}>{reply.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4 rtl:rotate-180" />}{t('send')}</Button>
        </div>
        {role === 'Client' && <p className="text-[11px] text-muted-foreground">{t('msgStored')}</p>}
      </form>
    </div>
  );
}
