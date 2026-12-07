import { createFileRoute } from '@tanstack/react-router';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Eye, EyeOff, Loader2, Pencil, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@project/components/ui/button';
import { Input } from '@project/components/ui/input';
import { Label } from '@project/components/ui/label';
import { Textarea } from '@project/components/ui/textarea';
import { Switch } from '@project/components/ui/switch';
import { Badge } from '@project/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@project/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@project/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@project/components/ui/alert-dialog';
import { PageHeader } from '../../components/AppShell';
import { EmptyHint } from '../../components/admin/shared';
import { adminDeleteHelpArticle, listHelpArticles, adminSaveHelpArticle } from '../../lib/admin-misc.functions';
import { LANGS } from '../../i18n';

export const Route = createFileRoute('/admin/help')({ component: HelpAdmin });

type Article = Awaited<ReturnType<typeof listHelpArticles>>[number];

function HelpAdmin() {
  const q = useQuery({ queryKey: ['help', 'admin'], queryFn: () => listHelpArticles() });
  const [editing, setEditing] = useState<Article | 'new' | null>(null);
  const [del, setDel] = useState<Article | null>(null);
  const qc = useQueryClient();
  const remove = useMutation({ mutationFn: (id: string) => adminDeleteHelpArticle({ data: { id } }), onSuccess: () => qc.invalidateQueries({ queryKey: ['help'] }), onError: e => toast.error(e.message) });
  return (
    <div className="space-y-4">
      <PageHeader title="Help Content" description="Built-in, translated guides always appear in the Help Center. Add your own articles here — they show to visitors using the language you choose (or every language)." actions={<Button onClick={() => setEditing('new')}><Plus className="h-4 w-4" />New article</Button>} />
      {!q.data?.length ? <EmptyHint>No custom articles yet.</EmptyHint> : (
        <ul className="space-y-2">
          {q.data.map(a => (
            <li key={a.id} className="panel flex flex-wrap items-center gap-3 p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium" dir="auto">{a.title}</p>
                <p className="text-xs text-muted-foreground">{a.category || 'General'} · {a.language === 'all' ? 'All languages' : LANGS.find(l => l.code === a.language)?.label ?? a.language} · order {a.sortOrder}</p>
              </div>
              <Badge variant={a.visible ? 'default' : 'outline'}>{a.visible ? <><Eye className="me-1 h-3 w-3" />Visible</> : <><EyeOff className="me-1 h-3 w-3" />Hidden</>}</Badge>
              <Button size="icon" variant="ghost" aria-label="Edit" onClick={() => setEditing(a)}><Pencil className="h-4 w-4" /></Button>
              <Button size="icon" variant="ghost" aria-label="Delete" onClick={() => setDel(a)}><Trash2 className="h-4 w-4" /></Button>
            </li>
          ))}
        </ul>
      )}
      {editing && <ArticleDialog article={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
      <AlertDialog open={!!del} onOpenChange={o => !o && setDel(null)}>
        <AlertDialogContent>
          <AlertDialogHeader><AlertDialogTitle>Delete “{del?.title}”?</AlertDialogTitle></AlertDialogHeader>
          <AlertDialogFooter><AlertDialogCancel>Cancel</AlertDialogCancel><AlertDialogAction onClick={() => del && remove.mutate(del.id)}>Delete</AlertDialogAction></AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

function ArticleDialog({ article, onClose }: { article: Article | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ title: article?.title ?? '', category: article?.category ?? '', body: article?.body ?? '', language: article?.language || 'all', sortOrder: article?.sortOrder ?? 100, visible: article?.visible ?? true });
  const save = useMutation({
    mutationFn: () => adminSaveHelpArticle({ data: { id: article?.id, ...f } }),
    onSuccess: async () => { toast.success('Article saved'); await qc.invalidateQueries({ queryKey: ['help'] }); onClose(); },
    onError: e => toast.error(e.message),
  });
  return (
    <Dialog open onOpenChange={o => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <form className="space-y-3" onSubmit={e => { e.preventDefault(); if (f.title.trim() && f.body.trim()) save.mutate(); }}>
          <DialogHeader><DialogTitle>{article ? 'Edit article' : 'New article'}</DialogTitle><DialogDescription>Plain text. Blank lines separate paragraphs.</DialogDescription></DialogHeader>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5 sm:col-span-2"><Label htmlFor="at">Title</Label><Input id="at" value={f.title} onChange={e => setF(p => ({ ...p, title: e.target.value }))} dir="auto" required /></div>
            <div className="space-y-1.5"><Label htmlFor="ac">Category</Label><Input id="ac" value={f.category} onChange={e => setF(p => ({ ...p, category: e.target.value }))} dir="auto" /></div>
            <div className="space-y-1.5">
              <Label>Language</Label>
              <Select value={f.language} onValueChange={v => setF(p => ({ ...p, language: v }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="all">All languages</SelectItem>{LANGS.map(l => <SelectItem key={l.code} value={l.code}>{l.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5"><Label htmlFor="ao">Sort order</Label><Input id="ao" type="number" value={f.sortOrder} onChange={e => setF(p => ({ ...p, sortOrder: Math.round(Number(e.target.value) || 0) }))} /></div>
            <div className="flex items-end gap-2 pb-2"><Switch id="av" checked={f.visible} onCheckedChange={v => setF(p => ({ ...p, visible: v }))} /><Label htmlFor="av">Visible</Label></div>
          </div>
          <div className="space-y-1.5"><Label htmlFor="ab">Body</Label><Textarea id="ab" value={f.body} onChange={e => setF(p => ({ ...p, body: e.target.value }))} rows={10} dir="auto" required /></div>
          <DialogFooter><Button type="button" variant="outline" onClick={onClose}>Cancel</Button><Button type="submit" disabled={save.isPending}>{save.isPending && <Loader2 className="h-4 w-4 animate-spin" />}Save</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
