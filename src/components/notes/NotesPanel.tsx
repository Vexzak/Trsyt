import { useState } from 'react';
import { MessageCircleHeart, Send, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { timeAgo } from '../../lib/utils';
import type { NoteRow, Profile } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Input';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { useToast } from '../../contexts/ToastContext';

export function NotesPanel({
  coupleId,
  owner,
  userId,
  isSuperuser,
  notes,
  profiles,
  onChanged,
  onNoteAdded
}: {
  coupleId: string;
  owner: { locationId?: string; dateId?: string };
  userId: string;
  isSuperuser: boolean;
  notes: NoteRow[];
  profiles: Record<string, Profile>;
  onChanged: () => void;
  onNoteAdded?: () => void;
}) {
  const { toast } = useToast();
  const [body, setBody] = useState('');
  const [saving, setSaving] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<NoteRow | null>(null);

  const submit = async () => {
    const trimmed = body.trim();
    if (!trimmed) return;
    setSaving(true);
    try {
      const { error } = await supabase.from('notes').insert({
        couple_id: coupleId,
        location_id: owner.locationId ?? null,
        date_id: owner.dateId ?? null,
        author_id: userId,
        body: trimmed
      });
      if (error) throw new Error(error.message);
      setBody('');
      toast('Note added', 'success');
      onChanged();
      onNoteAdded?.();
    } catch (err) {
      toast(err instanceof Error ? err.message : 'Could not save note.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const remove = async (note: NoteRow) => {
    const { error } = await supabase.from('notes').delete().eq('id', note.id);
    if (error) {
      toast(error.message, 'error');
      return;
    }
    onChanged();
  };

  return (
    <section>
      <h2 className="mb-3 flex items-center gap-2 font-serif text-2xl font-semibold text-charcoal">
        <MessageCircleHeart className="h-5 w-5 text-rose-400" /> Private notes
      </h2>

      <div className="mb-4 space-y-2">
        <Textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Write something only the two of you will see…"
          maxLength={4000}
          rows={3}
        />
        <div className="flex justify-end">
          <Button size="sm" onClick={() => void submit()} loading={saving} disabled={!body.trim()}>
            <Send className="h-3.5 w-3.5" /> Add note
          </Button>
        </div>
      </div>

      {notes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-sand bg-white/40 px-4 py-5 text-center text-sm text-charcoal-muted">
          No notes yet. Leave the first little message.
        </p>
      ) : (
        <ul className="space-y-2.5">
          {notes.map((note) => {
            const author = profiles[note.author_id];
            const canDelete = note.author_id === userId || isSuperuser;
            return (
              <li key={note.id} className="rounded-2xl border border-beige bg-white/80 p-3.5 shadow-card">
                <div className="flex items-start gap-3">
                  <Avatar name={author?.display_name || '?'} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-sm font-medium text-charcoal">{author?.display_name || 'Lovebird'}</p>
                      <span className="shrink-0 text-[11px] text-charcoal-muted">{timeAgo(note.created_at)}</span>
                    </div>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-charcoal-light">{note.body}</p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setPendingDelete(note)}
                      className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-rose-50 hover:text-brick"
                      aria-label="Delete note"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Delete this note?"
        message="This note will be permanently removed for both of you."
        confirmLabel="Delete note"
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete) void remove(pendingDelete);
          setPendingDelete(null);
        }}
      />
    </section>
  );
}
