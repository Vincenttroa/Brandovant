import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { z } from 'zod';
import { ArrowLeft, Loader2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Tabs, TabsList, TabsTrigger } from '@project/components/ui/tabs';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { PageHeader } from '../../components/AppShell';
import { ConversationList } from '../../components/messages/ConversationList';
import { AttachmentPicker, Thread, toPayload } from '../../components/messages/Thread';
import { createConversation } from '../../lib/messages.functions';
import { useI18n } from '../../i18n';

export const Route = createFileRoute('/portal/messages')({
  validateSearch: z.object({ c: z.string().optional() }),
  component: Messages,
});

function Messages() {
  const { t } = useI18n();
  const { c } = Route.useSearch();
  const navigate = useNavigate({ from: '/portal/messages' });
  const [status, setStatus] = useState<'all' | 'Open' | 'Resolved'>('all');
  const [open, setOpen] = useState(false);
  const select = (id?: string) => navigate({ search: { c: id } });
  return (
    <div className="space-y-4">
      <PageHeader title={t('msgTitle')} description={t('msgStored')} actions={<Button onClick={() => setOpen(true)}><Plus className="h-4 w-4" />{t('msgNew')}</Button>} />
      <div className="panel grid min-h-[560px] overflow-hidden lg:grid-cols-[320px_1fr]">
        <div className={c ? 'hidden border-e lg:block' : 'border-e'}>
          <div className="border-b p-3">
            <Tabs value={status} onValueChange={v => setStatus(v as typeof status)}>
              <TabsList className="w-full">
                <TabsTrigger value="all" className="flex-1">{t('all')}</TabsTrigger>
                <TabsTrigger value="Open" className="flex-1">{t('msgOpen')}</TabsTrigger>
                <TabsTrigger value="Resolved" className="flex-1">{t('msgResolved')}</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
          <ConversationList filters={{ status }} selected={c} onSelect={select} />
        </div>
        <div className={c ? 'flex flex-col' : 'hidden lg:flex lg:flex-col'}>
          {c ? (
            <>
              <Button variant="ghost" size="sm" className="m-2 self-start lg:hidden" onClick={() => select(undefined)}><ArrowLeft className="h-4 w-4 rtl:rotate-180" />{t('back')}</Button>
              <Thread key={c} id={c} role="Client" />
            </>
          ) : (
            <p className="m-auto p-8 text-sm text-muted-foreground">{t('msgSelect')}</p>
          )}
        </div>
      </div>
      <NewConversation open={open} onOpenChange={setOpen} onCreated={id => select(id)} />
    </div>
  );
}

function NewConversation({ open, onOpenChange, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; onCreated: (id: string) => void }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const [subject, setSubject] = useState('');
  const [category, setCategory] = useState<'inquiry' | 'issue' | 'suggestion'>('inquiry');
  const [body, setBody] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [touched, setTouched] = useState(false);
  const create = useMutation({
    mutationFn: async () => createConversation({ data: { subject, category, body, attachments: await toPayload(files) } }),
    onSuccess: async res => {
      toast.success(t('msgSent'));
      setSubject(''); setBody(''); setFiles([]); setTouched(false);
      onOpenChange(false);
      await qc.invalidateQueries({ queryKey: ['conversations'] });
      onCreated(res.id);
    },
    onError: e => toast.error(e.message),
  });
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (subject.trim() && body.trim()) create.mutate();
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <form onSubmit={submit} className="space-y-4">
          <DialogHeader>
            <DialogTitle>{t('msgNew')}</DialogTitle>
            <DialogDescription>{t('msgStored')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="subj">{t('msgSubject')}</Label>
            <Input id="subj" value={subject} onChange={e => setSubject(e.target.value)} maxLength={160} dir="auto" aria-invalid={touched && !subject.trim()} />
            {touched && !subject.trim() && <p className="text-xs text-destructive">{t('required')}</p>}
          </div>
          <div className="space-y-1.5">
            <Label>{t('msgCategory')}</Label>
            <Select value={category} onValueChange={v => setCategory(v as typeof category)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="inquiry">{t('cat_inquiry')}</SelectItem>
                <SelectItem value="issue">{t('cat_issue')}</SelectItem>
                <SelectItem value="suggestion">{t('cat_suggestion')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="body">{t('msgBody')}</Label>
            <Textarea id="body" value={body} onChange={e => setBody(e.target.value)} rows={5} maxLength={8000} dir="auto" aria-invalid={touched && !body.trim()} />
            {touched && !body.trim() && <p className="text-xs text-destructive">{t('required')}</p>}
          </div>
          <AttachmentPicker files={files} onChange={setFiles} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>{t('cancel')}</Button>
            <Button type="submit" disabled={create.isPending}>{create.isPending && <Loader2 className="h-4 w-4 animate-spin" />}{t('send')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
