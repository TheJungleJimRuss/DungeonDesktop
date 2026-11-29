import { useCallback, useEffect, useState, type FormEvent } from "react";
import { registerPanel, type PanelProps } from "./registry";
import { useChangeVersion } from "../sync/changeBus";
import {
  addPinnedNote, listPinnedNotes, movePinnedNote, removePinnedNote, updatePinnedNote, type PinnedNote,
} from "../storage/notes";
import { EmptyState } from "../ui/PanelStates";
import { GUARD } from "../ui/unsaved";
import RowMenu from "../ui/RowMenu";
import { firstWords, useMovedFocus } from "../ui/useMovedFocus";

function PinnedNotesPanel({ campaign }: PanelProps) {
  const [notes, setNotes] = useState<PinnedNote[] | null>(null);
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState<{ id: string; text: string } | null>(null);

  const refresh = useCallback(async () => setNotes(await listPinnedNotes(campaign.id)), [campaign.id]);
  const version = useChangeVersion("notes");
  useEffect(() => {
    let live = true;
    void listPinnedNotes(campaign.id).then((n) => live && setNotes(n));
    return () => { live = false; };
  }, [campaign.id, version]);

  const markMoved = useMovedFocus(notes?.map((n) => n.id), (id) => `pinned-${id}`);
  const act = (fn: () => Promise<void>) => async () => { await fn(); await refresh(); };

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!draft.trim()) return;
    await addPinnedNote(campaign.id, draft);
    setDraft("");
    await refresh();
  };
  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    if (editing.text.trim()) await updatePinnedNote(editing.id, editing.text);
    setEditing(null);
    await refresh();
  };

  return (
    <div className="pinned-notes">
      {notes && notes.length === 0 && <EmptyState>No pinned notes yet.</EmptyState>}
      <ul className="note-list">
        {notes?.map((n, i) => (
          <li key={n.id} id={`pinned-${n.id}`} className="row">
            {editing?.id === n.id ? (
              <form {...GUARD} className="row grow" onSubmit={save}>
                <input className="grow" aria-label="Edit note" autoFocus value={editing.text}
                  onChange={(e) => setEditing({ id: n.id, text: e.target.value })} />
                <button type="submit" className="primary">Save note</button>
                <button type="button" className="text-action" onClick={() => setEditing(null)}>Cancel</button>
              </form>
            ) : (
              <>
                <span className="grow">
                  <button type="button" className="text-action title note-text" data-note-text aria-label={`Edit note: ${n.text}`}
                    onClick={() => setEditing({ id: n.id, text: n.text })}>{n.text}</button>
                </span>
                <RowMenu label={`Actions for ${firstWords(n.text)}`} items={[
                  ...(i > 0 ? [{ label: "Move up", onSelect: () => { markMoved(n.id); void act(() => movePinnedNote(campaign.id, n.id, -1))(); } }] : []),
                  ...(i < notes.length - 1 ? [{ label: "Move down", onSelect: () => { markMoved(n.id); void act(() => movePinnedNote(campaign.id, n.id, 1))(); } }] : []),
                  { label: "Remove", danger: true, onSelect: () => void act(() => removePinnedNote(n.id))() },
                ]} />
              </>
            )}
          </li>
        ))}
      </ul>
      <form className="row" onSubmit={add}>
        <input className="grow" aria-label="New pinned note" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="text-action" type="submit">+ Add note</button>
      </form>
    </div>
  );
}

registerPanel({ id: "pinned-notes", title: "Pinned notes", component: PinnedNotesPanel });
