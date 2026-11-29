import { useState, type FormEvent } from "react";
import { registerPanel, type PanelProps } from "./registry";
import {
  carryOverToNextSession, createSession, deleteSession, resolveSession, selectSession, setCurrentSession,
  updateSession, useSelectedSessionId, useSessions, type Session,
} from "../storage/sessions";
import { Loading, EmptyState } from "../ui/PanelStates";
import { GUARD } from "../ui/unsaved";
import RowMenu from "../ui/RowMenu";

function SessionEditor({ session }: { session: Session }) {
  const [title, setTitle] = useState(session.title);
  const [summary, setSummary] = useState(session.summary);
  const [log, setLog] = useState(session.log);
  const saveDetails = (e: FormEvent) => {
    e.preventDefault();
    if (title.trim()) void updateSession(session.id, { title: title.trim(), summary });
  };
  return (
    <div className="session-editor">
      <form {...GUARD} className="npc-form" onSubmit={saveDetails}>
        <label><span className="muted">Session title</span><input value={title} onChange={(e) => setTitle(e.target.value)} /></label>
        <label><span className="muted">Summary</span><textarea rows={3} value={summary} onChange={(e) => setSummary(e.target.value)} /></label>
        <div className="row end"><button type="submit" className="primary">Save session</button></div>
      </form>
      <form {...GUARD} className="npc-form" onSubmit={(e) => { e.preventDefault(); void updateSession(session.id, { log }); }}>
        <label><span className="muted">Post-session log</span><textarea rows={4} value={log} onChange={(e) => setLog(e.target.value)} /></label>
        <div className="row end"><button type="submit" className="text-action">Save log</button></div>
      </form>
    </div>
  );
}

function SessionPrepPanel({ campaign }: PanelProps) {
  const sessions = useSessions(campaign.id);
  const selected = useSelectedSessionId(campaign.id);
  const [title, setTitle] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);
  if (!sessions) return <Loading />;
  const active = resolveSession(sessions, selected);
  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const s = await createSession(campaign.id, { title: title.trim() });
    setTitle("");
    selectSession(campaign.id, s.id);
  };
  return (
    <div className="session-prep">
      {sessions.length === 0 ? <EmptyState>No sessions yet. Add one below.</EmptyState> : (
        <ul className="npc-items">
          {sessions.map((s) => (
            <li key={s.id}>
              <div className="row">
                <button className="text-toggle session-name" aria-pressed={active?.id === s.id} onClick={() => selectSession(campaign.id, s.id)}>
                  <span className="name">{s.title}{s.current ? " (current)" : ""}</span>
                </button>
                <RowMenu label={`Actions for ${s.title}`} items={[
                  ...(s.current ? [] : [{ label: "Mark as current", onSelect: () => void setCurrentSession(campaign.id, s.id) }]),
                  { label: "Carry over to next session",
                    onSelect: () => void carryOverToNextSession(campaign.id, s.id).then((n) => n && selectSession(campaign.id, n.id)) },
                  { label: "Delete session", danger: true, onSelect: () => setConfirming(s.id) },
                ]} />
              </div>
              {confirming === s.id && (
                <div className="row" role="alert">
                  <span>Delete "{s.title}" and its scenes?</span>
                  <button className="danger" autoFocus onClick={() => { setConfirming(null); void deleteSession(s.id); }}>Confirm delete session</button>
                  <button className="text-action" onClick={() => setConfirming(null)}>Cancel</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <form className="row" onSubmit={add}>
        <input className="grow" aria-label="New session title" placeholder="New session title" value={title} onChange={(e) => setTitle(e.target.value)} />
        <button type="submit" className="text-action">+ Add session</button>
      </form>
      {active && <SessionEditor key={active.id} session={active} />}
    </div>
  );
}

export default registerPanel({ id: "session-prep", title: "Sessions", component: SessionPrepPanel });
