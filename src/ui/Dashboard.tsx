import { useEffect, useLayoutEffect, useRef, useState } from "react";
import ThemeButton from "./ThemeButton";
import type { Campaign } from "../storage";
import { setLastMode } from "../storage";
import { DASHBOARD_SHORTCUT, MODES, getMode, type ModeDefinition, type ModeId, type PanelPlacement } from "../modes/modes";
import { useShortcut, useShortcutListener } from "../shortcuts/shortcuts";
import ModeLayout, { PanelFrame } from "./ModeLayout";
import { EmptyState, ModeSwitchContext } from "./PanelStates";
import GlobalSearch from "./GlobalSearch";
import { useDashboard } from "../storage/dashboard";
import { DashboardToolbar, useDashboardEditing } from "./DashboardCustomizer";
import DashboardGrid from "./DashboardGrid";
import QuickAdd from "./QuickAdd";
import { confirmLeave, trackUnsaved } from "./unsaved";
import ShortcutHelp from "./ShortcutHelp";
import { selectionIdOf, selectStatBlock } from "../srd/selection";
import { customSelectionId } from "../storage/customEntries";
import { FONT_CREDIT, SRD_ATTRIBUTION, SRD_CHANGES } from "../srd/attribution";
import { slideModes, snapshotForSlide, withViewTransition } from "../theme/motion";

/** Registers Esc and one switch shortcut per Mode with the central shortcut layer. */
function ModeShortcuts({ select }: { select: (id: ModeId | null) => void }) {
  useShortcutListener();
  useShortcut(DASHBOARD_SHORTCUT, "Dashboard", () => select(null));
  return <>{MODES.map((m) => <ModeShortcut key={m.id} mode={m} select={select} />)}</>;
}

function ModeShortcut({ mode, select }: { mode: ModeDefinition; select: (id: ModeId | null) => void }) {
  useShortcut(mode.shortcut, mode.label, () => select(mode.id));
  return null;
}

export const STAT_BLOCKS_SHORTCUT = "Alt+S";

/** Opens global search with Ctrl+K (Cmd+K on macOS). */
function SearchShortcuts({ open, help, statBlocks }: { open: () => void; help: () => void; statBlocks: () => void }) {
  useShortcut(STAT_BLOCKS_SHORTCUT, "Show or hide Stat Blocks", statBlocks);
  useShortcut("Shift+?", "Keyboard shortcuts", help);
  useShortcut("?", "Keyboard shortcuts", help);
  useShortcut("Ctrl+K", "Search", open);
  useShortcut("Meta+K", "Search", open);
  return null;
}

/** The Stat Blocks panel, floating over the rest of the screen until toggled off (navbar button or Close). */
function StatBlockDrawer({ campaign, onClose }: { campaign: Campaign; onClose: () => void }) {
  return (
    <aside className="stat-drawer" aria-label="Stat Block drawer">
      <button className="text-action panel-ctl" onClick={onClose}>Close Stat Block</button>
      <PanelFrame panelId="stat-blocks" campaign={campaign} />
    </aside>
  );
}

const placementOf = (e: { panelId: string }): PanelPlacement => ({ panelId: e.panelId, col: 1, colSpan: 1, row: 1, rowSpan: 1 });

/** Position in the Mode nav: Dashboard first, then the Modes in order. */
const modeOrder = (id: ModeId | null) => (id ? MODES.findIndex((m) => m.id === id) : -1);

/** The Campaign screen: the Dashboard, or one of the Modes, plus the switcher. */
export default function Dashboard({ campaign, onExit }: { campaign: Campaign; onExit: () => void }) {
  const [mode, setMode] = useState<ModeId | null>(null); // null = Dashboard
  const last = getMode(campaign.lastMode);
  const [remembered, setRemembered] = useState(last);
  const current = getMode(mode ?? undefined);
  const [searching, setSearching] = useState(false);
  const [helping, setHelping] = useState(false);
  const [drawer, setDrawer] = useState(false);
  // Overlays close through the View Transition helper (spec 0018): gone from the DOM at once, faded out by the browser.
  const toggleDrawer = () => (drawer ? withViewTransition(() => setDrawer(false)) : setDrawer(true));
  const openFromSearch = (id: string) => withViewTransition(() => { selectStatBlock(campaign.id, id); setDrawer(true); setSearching(false); });
  useEffect(() => {
    document.title = `${current ? current.label : "Dashboard"} · ${campaign.name} · Dungeon Desktop`;
    return () => { document.title = "Dungeon Desktop"; };
  }, [current, campaign.name]);
  const [customizing, setCustomizing] = useState(false);
  const entries = useDashboard(campaign);
  const editing = useDashboardEditing(campaign.id, entries);
  const onDashboard = !current;
  const layout = current ? current.layout : entries.map(placementOf);

  // Spec 0018: a Mode change slides the old content out and the new in (Web Animations on a copy), not a View
  // Transition, which would swallow clicks while it runs (the DM clicks the Map straight after Alt+2). Forward in the
  // Mode order (Dashboard first) slides left, back slides right. Cancelling confirmLeave changes no mode, so no slide.
  const content = useRef<HTMLElement>(null);
  const ghost = useRef<HTMLElement | null>(null);
  const shownMode = useRef(mode);
  useLayoutEffect(() => {
    if (shownMode.current === mode) return;
    const dir = modeOrder(mode) >= modeOrder(shownMode.current) ? 1 : -1;
    shownMode.current = mode;
    slideModes(content.current, ghost.current, dir);
    ghost.current = null;
  }, [mode]);

  const select = (id: ModeId | null) => {
    if (id !== mode && !confirmLeave()) return;
    if (id !== mode) ghost.current = snapshotForSlide(content.current);
    setMode(id);
    setCustomizing(false); // leaving (or re-entering) the Dashboard ends customizing
    if (id) {
      setRemembered(getMode(id));
      void setLastMode(campaign.id, id);
    }
  };

  return (
    <div className="shell">
      <ModeShortcuts select={select} />
      <a className="skip-link" href="#main-content">Skip to content</a>
      <SearchShortcuts open={() => setSearching(true)} help={() => setHelping(true)} statBlocks={toggleDrawer} />
      <header className="topbar">
        <button className="text-action" onClick={() => { if (confirmLeave()) onExit(); }}>All campaigns</button>
        <span className="campaign-name">{campaign.name}</span>
        <button className="text-action" onClick={() => setSearching(true)} aria-keyshortcuts="Control+K Meta+K" title="Search (Ctrl+K or Cmd+K)">
          Search
        </button>
        <QuickAdd campaign={campaign} />
        <button className="text-toggle" onClick={() => select(null)} aria-current={mode === null ? "page" : undefined}>
          Dashboard
        </button>
        <button className="text-toggle stat-toggle" onClick={toggleDrawer} aria-pressed={drawer} aria-keyshortcuts={STAT_BLOCKS_SHORTCUT} title={`Show or hide Stat Blocks (${STAT_BLOCKS_SHORTCUT})`}>
          Stat Blocks
        </button>
        <nav aria-label="Modes" className="mode-nav">
          {MODES.map((m) => (
            <button
              key={m.id}
              className="text-toggle"
              onClick={() => select(m.id)}
              aria-current={mode === m.id ? "page" : undefined}
              aria-keyshortcuts={m.shortcut}
              title={`${m.label} (${m.shortcut})`}
            >
              {m.label}
            </button>
          ))}
        </nav>
        <button className="text-action glyph" onClick={() => setHelping(true)} aria-label="Keyboard shortcuts" title="Keyboard shortcuts (?)">?</button>
        <ThemeButton />
      </header>
      <ModeSwitchContext.Provider value={select}>
      <main ref={content} className="panel-area" id="main-content" tabIndex={-1} {...trackUnsaved}>
        <div className="row mode-head">
          <h1>{current ? current.label : "Dashboard"}</h1>
          {!current && remembered && (
            <button className="primary" onClick={() => select(remembered.id)}>
              Continue in {remembered.label}
            </button>
          )}
          {onDashboard && (
            <button className="text-action" onClick={() => setCustomizing((c) => !c)}>{customizing ? "Done" : "Customize Dashboard"}</button>
          )}
        </div>
        {onDashboard && customizing && <DashboardToolbar entries={entries} editing={editing} />}
        {onDashboard
          ? <DashboardGrid entries={entries} campaign={campaign} editing={customizing ? editing : undefined} />
          : <ModeLayout layout={layout} campaign={campaign} modeId={current?.id} />}
        {onDashboard && entries.length === 0 && (
          <EmptyState action={!customizing && <button className="text-action" onClick={() => setCustomizing(true)}>Choose panels</button>}>
            Your Dashboard is empty. Customize it, then use "Add panel" to choose what to show.
          </EmptyState>
        )}
      </main>
      </ModeSwitchContext.Provider>
      {drawer && (
        <StatBlockDrawer campaign={campaign} onClose={() => withViewTransition(() => setDrawer(false))} />
      )}
      {helping && <ShortcutHelp onClose={() => withViewTransition(() => setHelping(false))} />}
      {searching && (
        <GlobalSearch campaignId={campaign.id} onClose={() => withViewTransition(() => setSearching(false))}
          onOpenCustom={(c) => openFromSearch(customSelectionId(c.id))}
          onOpen={(h) => openFromSearch(selectionIdOf(h))} />
      )}
      <footer className="srd-attribution muted">{SRD_ATTRIBUTION} {SRD_CHANGES} {FONT_CREDIT}</footer>
    </div>
  );
}
