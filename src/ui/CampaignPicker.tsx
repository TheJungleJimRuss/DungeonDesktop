import { useCallback, useEffect, useState } from "react";
import * as repo from "../storage";
import type { Campaign } from "../storage";
import { downloadCampaign, ImportCampaign, UpdateCampaigns } from "./CampaignPortability";
import RowMenu from "./RowMenu";
import { getMode } from "../modes/modes";
import ThemeButton from "./ThemeButton";
import { withViewTransition } from "../theme/motion";

const rtf = new Intl.RelativeTimeFormat(undefined, { numeric: "auto" });
/** "today", "yesterday", "3 days ago", "2 months ago"... */
export function relativeDay(ms: number, now = Date.now()): string {
  const days = Math.round((startOfDay(ms) - startOfDay(now)) / 86_400_000);
  if (days > -30) return rtf.format(days, "day");
  if (days > -365) return rtf.format(Math.round(days / 30), "month");
  return rtf.format(Math.round(days / 365), "year");
}
function startOfDay(ms: number) { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); }

export default function CampaignPicker({ onOpen }: { onOpen: (c: Campaign) => void }) {
  const [campaigns, setCampaigns] = useState<Campaign[] | null>(null);
  const [newName, setNewName] = useState("");
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<Campaign | null>(null);
  const closeDelete = () => withViewTransition(() => setDeleting(null));

  const [nameError, setNameError] = useState(false);

  useEffect(() => {
    if (!deleting) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setDeleting(null); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deleting]);

  const refresh = useCallback(async () => setCampaigns(await repo.listCampaigns()), []);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const run = (fn: () => Promise<unknown>) => async () => {
    await fn();
    await refresh();
  };

  return (
    <main className="picker">
      {/* The cover: the app name in blackletter between gold rules, like the front board of a bound book. */}
      <header className="picker-head">
        <div className="picker-theme"><ThemeButton /></div>
        <h1 className="picker-brand">Dungeon Desktop</h1>
        <p className="picker-rule" aria-hidden="true"><span className="lozenge" /></p>
        <h2 className="picker-title">Choose a campaign</h2>
        <p className="muted picker-note">Everything stays on this device. Export a campaign to back it up or move it.</p>
      </header>
      <form
        className="row picker-create"
        onSubmit={(e) => {
          e.preventDefault();
          if (!newName.trim()) {
            setNameError(true);
            return;
          }
          setNameError(false);
          void run(() => repo.createCampaign(newName))().then(() => setNewName(""));
        }}
      >
        <input aria-label="New campaign name" placeholder="New campaign name" value={newName} onChange={(e) => { setNewName(e.target.value); setNameError(false); }} aria-invalid={nameError || undefined} />
        <button type="submit" className="text-action">Create campaign</button>
      </form>
      {nameError && <p role="alert" className="import-error">Enter a campaign name first.</p>}

      <ImportCampaign onImported={() => void refresh()} />
      <UpdateCampaigns onUpdated={() => void refresh()} />
      {exportError && <p role="alert" className="import-error">{exportError}</p>}

      {campaigns === null ? null : campaigns.length === 0 ? (
        <div className="empty-state picker-empty">
          <p className="muted">No campaigns yet. Create one to begin.</p>
        </div>
      ) : (
        <ul className="campaign-list">
          {campaigns.map((c) => (
            <li key={c.id} aria-label={c.name} className="row">
              {renaming?.id === c.id ? (
                <form
                  className="row grow"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!renaming.name.trim()) return;
                    void run(() => repo.renameCampaign(c.id, renaming.name))().then(() => setRenaming(null));
                  }}
                >
                  <input aria-label="Campaign name" autoFocus value={renaming.name} onChange={(e) => setRenaming({ id: c.id, name: e.target.value })} />
                  <button type="submit" className="text-action">Save</button>
                  <button type="button" className="text-action" onClick={() => setRenaming(null)}>Cancel</button>
                </form>
              ) : (
                <>
                  {/* A contents-page entry: the name opens the Campaign, a dotted leader runs to where it was left. */}
                  <button className="text-action title toc-name" aria-label={`Open ${c.name}`} onClick={() => onOpen(c)}>{c.name}</button>
                  <span className="toc-leader" aria-hidden="true" />
                  <span className="campaign-meta muted">
                    {getMode(c.lastMode) ? <>{getMode(c.lastMode)!.label}, </> : null}created {relativeDay(c.createdAt)}
                  </span>
                  <RowMenu label={`Actions for ${c.name}`} items={[
                    { label: "Rename", onSelect: () => setRenaming({ id: c.id, name: c.name }) },
                    { label: "Duplicate", onSelect: () => void run(() => repo.duplicateCampaign(c.id))() },
                    { label: "Export", onSelect: () => void downloadCampaign(c, setExportError) },
                    { label: "Delete", danger: true, onSelect: () => setDeleting(c) },
                  ]} />
                </>
              )}
            </li>
          ))}
        </ul>
      )}

      {deleting && (
        <div className="backdrop" onClick={(e) => { if (e.target === e.currentTarget) closeDelete(); }}>
          <div role="dialog" aria-modal="true" aria-labelledby="del-title" className="dialog">
            <h2 id="del-title">Delete "{deleting.name}"?</h2>
            <p>This permanently removes the campaign and everything in it. It cannot be undone.</p>
            <div className="row end">
              <button autoFocus className="text-action" onClick={closeDelete}>Cancel</button>
              <button
                className="danger"
                onClick={() => {
                  const id = deleting.id;
                  closeDelete();
                  void run(() => repo.deleteCampaign(id))();
                }}
              >
                Delete campaign
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
