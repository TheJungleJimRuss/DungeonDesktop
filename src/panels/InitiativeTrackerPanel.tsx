import { useEffect, useMemo, useState, type CSSProperties, type FormEvent } from "react";
import { registerPanel, type PanelProps } from "./registry";
import { requestRoll } from "../dice/roller";
import { loadMonsters, type Monster } from "../srd/monsters";
import { buildIndex, search } from "../srd/search";
import { currentHpOf, listParty, writeBackPartyHp, type PartyMember } from "../storage/party";
import { monsterFromEntry, useCustomEntries } from "../storage/customEntries";
import { endEncounter, saveEncounter, startEncounter, useActiveEncounter } from "../storage/encounters";
import { useMaps } from "../storage/maps";
import { DefeatModeToggle, HpBar, HpControls, HpStateText, hpMenuItems, rowStateClass, useAmountDraft, useHpRolls } from "./HpControls";
import RowMenu, { type RowMenuItem } from "../ui/RowMenu";
import { useChangeVersion } from "../sync/changeBus";
import { CombatExtras, LairRow, monsterCombatants } from "./CombatExtras";
import { ConditionControls, ConditionNotices, ConditionSummary } from "./ConditionControls";
import { advanceTurnWithConditions } from "../combat/conditions";
import AwardXpStep from "./AwardXpStep";
import AddNpcCombatants from "./AddNpcCombatants";
import AddSelect from "./AddSelect";
import EncounterDifficulty from "./EncounterDifficulty";
import { foldMotion, scrollIntoViewIfHidden, useHpFlash, useRowEntrance, useTurnFade, withViewTransition } from "../theme/motion";
import { pickCombatant, useCombatPick } from "../combat/combatSelection";
import { SaveEncounterButton, SaveEncounterForm, SavedEncounterList } from "./SavedEncounters";
import {
  abilityMod, addCombatant, maxHpOf, canMoveTie, canRejoinGroup, groupKeyOf, moveTie, rejoinGroup, splitFromGroup, removeCombatant, rewindTurn, setInitiative, slotLead, slotsOf,
  type Combatant, type Encounter, type NewCombatant, type Slot,
} from "../combat/rules";

/** Initiative field: a draft that commits on Enter or blur, so the order does not jump while typing. */
function InitiativeInput({ id, name, value, needsRoll, onCommit }: { id: string; name: string; value?: number; needsRoll?: boolean; onCommit: (v: number | undefined) => void }) {
  const [draft, setDraft] = useState(value === undefined ? "" : String(value));
  useEffect(() => setDraft(value === undefined ? "" : String(value)), [value]);
  const commit = () => {
    const n = draft.trim() === "" ? undefined : Number(draft);
    if (n === undefined || Number.isFinite(n)) { if (n !== value) onCommit(n); }
  };
  return (
    <input id={`init-${id}`} className={"init-input" + (needsRoll ? " needs-roll" : "")} type="number" aria-label={`Initiative ${name}`} value={draft}
      placeholder={needsRoll ? "?" : undefined}
      onChange={(e) => setDraft(e.target.value)} onBlur={commit}
      onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); commit(); } }} />
  );
}

const ALL_PARTY = "__all__";
const partyCombatant = (m: PartyMember): NewCombatant =>
  ({ kind: "party", name: m.name, hp: currentHpOf(m), maxHp: m.maxHp, dexMod: 0, partyId: m.id });

function AddCombatants({ campaign, inFight, onAdd }: { campaign: PanelProps["campaign"]; inFight: Set<string>; onAdd: (c: NewCombatant[]) => void }) {
  const [party, setParty] = useState<PartyMember[]>([]);
  const partyVersion = useChangeVersion("party");
  useEffect(() => { void listParty(campaign.id).then(setParty); }, [campaign.id, partyVersion]);
  const [srd, setSrd] = useState<Monster[]>([]);
  useEffect(() => { void loadMonsters().then(setSrd); }, []);
  const customs = useCustomEntries(campaign.id);
  const index = useMemo(
    () => buildIndex([...srd, ...(customs ?? []).filter((e) => e.kind === "monster").map(monsterFromEntry)]),
    [srd, customs],
  );
  const [query, setQuery] = useState("");
  const hits = useMemo(() => search(index, query, 8), [index, query]);
  const [adhoc, setAdhoc] = useState({ name: "", hp: "", init: "" });
  const [count, setCount] = useState("1");
  const copies = Math.min(20, Math.max(1, Math.floor(Number(count)) || 1));
  const free = party.filter((m) => !inFight.has(m.id));

  const addMonster = (m: Monster) => onAdd(Array.from({ length: copies }, () =>
    monsterCombatants(m, { kind: "monster", name: m.name, hp: m.hp, dexMod: abilityMod(m.abilities.dex), monsterId: m.id })).flat());
  const submitAdhoc = (e: FormEvent) => {
    e.preventDefault();
    if (!adhoc.name.trim()) return;
    const init = adhoc.init.trim() === "" ? undefined : Number(adhoc.init);
    onAdd([{ kind: "adhoc", name: adhoc.name.trim(), hp: Number(adhoc.hp) || 0, dexMod: 0, initiative: Number.isFinite(init) ? init : undefined }]);
    setAdhoc({ name: "", hp: "", init: "" });
  };

  return (
    <div className="init-add">
      <div className="row" aria-label="Add players">
        <AddSelect label="Add Party member" prompt={free.length || !party.length ? "Add player…" : "Party all in"} options={free.map((m) => ({ value: m.id, label: m.name }))}
          extra={free.length > 1 ? [{ value: ALL_PARTY, label: `Entire Party (${free.length})` }] : undefined}
          onPick={(id) => onAdd(free.filter((m) => id === ALL_PARTY || m.id === id).map(partyCombatant))} />
        <AddNpcCombatants campaignId={campaign.id} onAdd={onAdd} />
      </div>
      <div className="row init-search">
        <label className="grow">Search monsters
          <input type="search" aria-label="Search monsters" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Goblin" />
        </label>
        <label>How many
          <input className="init-input" type="number" min={1} max={20} aria-label="How many" value={count}
            onChange={(e) => setCount(e.target.value)} onBlur={() => setCount(String(copies))} />
        </label>
      </div>
      {hits.length > 0 && (
        <ul className="init-hits" aria-label="Monster results">
          {hits.map((m) => (
            <li key={m.id}><button className="text-action" onClick={() => addMonster(m)} aria-label={`Add ${m.name}`}>{copies > 1 ? `${copies} × ${m.name}` : m.name}</button>{" "}
              <span className="muted">CR {m.cr} · HP {m.hp}</span></li>
          ))}
        </ul>
      )}
      <form className="row" onSubmit={submitAdhoc} aria-label="Add ad-hoc combatant">
        <input aria-label="Ad-hoc name" placeholder="Name" value={adhoc.name} onChange={(e) => setAdhoc({ ...adhoc, name: e.target.value })} />
        <input aria-label="Ad-hoc initiative" type="number" placeholder="Init" value={adhoc.init} onChange={(e) => setAdhoc({ ...adhoc, init: e.target.value })} />
        <input aria-label="Ad-hoc HP" type="number" placeholder="HP" value={adhoc.hp} onChange={(e) => setAdhoc({ ...adhoc, hp: e.target.value })} />
        <button type="submit" className="text-action">Add ad-hoc</button>
      </form>
    </div>
  );
}

function InitiativeTracker({ campaign }: PanelProps) {
  const enc = useActiveEncounter(campaign.id);
  if (enc === undefined) return null;
  if (enc === null) return <NoEncounter campaign={campaign} />;
  return <Tracker campaign={campaign} enc={enc} />;
}

/** Start an Encounter on a picked Map, or (the default) on a blank one made for it. */
function NoEncounter({ campaign }: { campaign: PanelProps["campaign"] }) {
  const maps = useMaps(campaign.id);
  const [mapId, setMapId] = useState("");
  const [starting, setStarting] = useState(false); // a double click must not make two Maps and two Encounters
  const start = async () => {
    if (starting) return;
    setStarting(true);
    try { await saveEncounter(await startEncounter(campaign.id, maps?.some((m) => m.id === mapId) ? mapId : undefined)); }
    finally { setStarting(false); }
  };
  return (
    <div className="initiative">
      <p className="muted">No Encounter in progress.</p>
      <div className="row">
        <label>Map{" "}
          <select aria-label="Encounter map" value={mapId} onChange={(e) => setMapId(e.target.value)}>
            <option value="">New blank map</option>
            {maps?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </label>
        <button className="primary" disabled={starting} onClick={() => void start()}>Start encounter</button>
      </div>
      <SavedEncounterList campaignId={campaign.id} />
    </div>
  );
}

/** Ending clears the order, HP and conditions, so it asks first, and asks whether its Tokens stay on the Map. */
function EndEncounterButton({ onEnd }: { onEnd: (keepTokens: boolean) => void }) {
  const [asking, setAsking] = useState(false);
  const [keep, setKeep] = useState(false);
  if (!asking) return <button className="text-action danger" onClick={() => { setKeep(false); setAsking(true); }}>End encounter</button>;
  return (
    <span className="confirm-inline" role="group" aria-label="Confirm end encounter">
      <span>End encounter? Order, HP and conditions are cleared (party HP is kept).</span>
      <label><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep its tokens on the map</label>
      <button className="danger" autoFocus onClick={() => { setAsking(false); onEnd(keep); }}>Yes, end it</button>
      <button className="text-action" onClick={() => setAsking(false)}>Keep fighting</button>
    </span>
  );
}

type Update = (fn: (e: Encounter) => Encounter) => void;
const KIND_LABEL = { party: "Party", monster: "Monster", lair: "Lair", adhoc: "Ad-hoc" } as const;

/** One Combatant in the order, alone or (`member`) inside a Monster group's row. The open row keeps HP, death saves,
 *  concentration, legendary/lair uses and conditions; Temp HP, Roll HP, Move up / down, Show Stat Block and Remove sit
 *  in its Row menu. A member has no initiative box or fold button: the group's row holds both. */
function CombatantRow({ c, enc, campaignId, update, turnFade, collapsed, selected, onToggle, hpRoll, moveItems, groupItems = [], enter, member }: {
  c: Combatant; enc: Encounter; campaignId: string; update: Update; turnFade: CSSProperties; enter: string;
  collapsed: boolean; selected: boolean; onToggle: () => void; hpRoll?: string; moveItems: RowMenuItem[]; groupItems?: RowMenuItem[]; member?: boolean;
}) {
  const draft = useAmountDraft();
  const flash = useHpFlash(c.id, c.hp);
  const active = !member && c.id === enc.activeId;
  const items: RowMenuItem[] = [
    ...(c.kind === "lair" ? [] : hpMenuItems(c, update, draft, hpRoll)),
    ...moveItems,
    ...groupItems,
    { label: "Show Stat Block", onSelect: () => pickCombatant(campaignId, { combatantId: c.id, activeId: enc.activeId }) },
    { label: "Remove", danger: true, onSelect: () => update((e) => removeCombatant(e, c.id)) },
  ];
  return (
    <li id={`row-${c.id}`} aria-label={c.name} aria-current={active ? "true" : undefined} style={turnFade} {...flash.attrs}
      className={(active ? "init-row active" : "init-row") + (member ? " member" : "") + (collapsed ? " collapsed" : "") + (selected ? " selected" : "") + rowStateClass(c) + flash.className + enter}>
      <div className="init-top">
        <div className="init-line">
          {!member && <InitiativeInput id={c.id} name={c.name} value={c.initiative} needsRoll={c.kind === "party" && c.initiative === undefined}
            onCommit={(v) => update((e) => setInitiative(e, c.id, v))} />}
          {!member && enc.activeId !== undefined && !active
            ? <button className="text-action title name" aria-label={`${collapsed ? "Expand" : "Collapse"} ${c.name}`} aria-expanded={!collapsed} onClick={onToggle}>
                {c.name} <span className="muted fold-mark" aria-hidden="true">▾</span>
              </button>
            : <span className="name">{c.name}</span>}
          {collapsed && <ConditionSummary c={c} />}
          {c.kind !== "lair" && (
            <span className="init-vitals">
              {collapsed && <span className="init-hp">{c.hp}/{maxHpOf(c)} HP<HpStateText c={c} /></span>}
              <HpBar hp={c.hp} max={maxHpOf(c)} party={c.kind === "party"} />
            </span>
          )}
          <span className="init-meta">
            {!member && <span className={"init-kind kind-" + c.kind}>{KIND_LABEL[c.kind]}</span>}
            {active && <span className="init-turn">Active turn</span>}
            {selected && <span className="init-selected">Selected</span>}
          </span>
        </div>
        <RowMenu label={`Actions for ${c.name}`} items={items} />
      </div>
      <div className="init-details fold-body" hidden={collapsed}>
        {c.kind === "lair" ? <LairRow c={c} round={enc.round} update={update} /> : (<>
          <HpControls c={c} update={update} draft={draft} />
          <CombatExtras c={c} update={update} />
        </>)}
        <ConditionControls c={c} update={update} />
      </div>
    </li>
  );
}

/** A slot's stable key: its monster group's key (which survives members leaving or splitting out), else its Combatant's id. */
const slotKey = (s: Slot) => groupKeyOf(s.members[0]) ?? s.members[0].id;
/** The key made safe for a DOM id. */
const domKey = (key: string) => key.replace(/[^A-Za-z0-9_-]/g, "_");

/** A Monster group: one row with the shared initiative box, the fold button and its members listed inside. */
function GroupRow({ domId, slot, enc, campaignId, update, turnFade, collapsed, onToggle, moveItems, children }: {
  domId: string; slot: Slot; enc: Encounter; campaignId: string; update: Update; turnFade: CSSProperties; collapsed: boolean;
  onToggle: () => void; moveItems: RowMenuItem[]; children: React.ReactNode;
}) {
  const first = slot.members[0];
  const label = `${slot.name} ×${slot.members.length}`;
  const active = slot.members.some((m) => m.id === enc.activeId);
  const items: RowMenuItem[] = [
    ...moveItems,
    { label: "Show Stat Block", onSelect: () => pickCombatant(campaignId, { combatantId: slotLead(slot).id, activeId: enc.activeId }) },
    { label: "Remove group", danger: true, onSelect: () => update((e) => slot.members.reduce((acc, m) => removeCombatant(acc, m.id), e)) },
  ];
  return (
    <li id={`group-${domId}`} aria-label={label} aria-current={active ? "true" : undefined} style={turnFade}
      className={(active ? "init-row active" : "init-row") + " init-group" + (collapsed ? " collapsed" : "")}>
      <div className="init-top">
        <div className="init-line">
          <InitiativeInput id={first.id} name={label} value={first.initiative} onCommit={(v) => update((e) => setInitiative(e, first.id, v))} />
          {enc.activeId !== undefined && !active
            ? <button className="text-action title name" aria-label={`${collapsed ? "Expand" : "Collapse"} ${label}`} aria-expanded={!collapsed} onClick={onToggle}>
                {label} <span className="muted fold-mark" aria-hidden="true">▾</span>
              </button>
            : <span className="name">{label}</span>}
          <span className="init-meta">
            <span className="init-kind kind-monster">Monster</span>
            {active && <span className="init-turn">Active turn</span>}
          </span>
        </div>
        <RowMenu label={`Actions for ${label}`} items={items} />
      </div>
      <ol className="init-members" aria-label={`${label} members`}>{children}</ol>
    </li>
  );
}

function Tracker({ campaign, enc }: { campaign: PanelProps["campaign"]; enc: Encounter }) {
  const update = (fn: (e: Encounter) => Encounter) => void saveEncounter(fn(enc));
  // One roll per Monster group (setInitiative gives it to every member), one per lone monster.
  const rollMonsters = () => update((e) => slotsOf(e).reduce((acc, s) => {
    const c = s.members[0];
    if (c.kind !== "monster") return acc;
    const r = requestRoll(`1d20${c.dexMod < 0 ? "-" : "+"}${Math.abs(c.dexMod)}`);
    return r.ok ? setInitiative(acc, c.id, r.total) : acc;
  }, e));
  const addAll = (list: NewCombatant[]) => update((e) => list.reduce(addCombatant, e));
  const n = enc.combatants.length;
  const hpRolls = useHpRolls(campaign.id);
  const pick = useCombatPick(campaign.id);
  const enter = useRowEntrance(enc.combatants.map((c) => c.id), enc.id);
  const selectedId = pick && pick.activeId === enc.activeId ? pick.combatantId : undefined;
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const toggleOpen = (key: string, id: string) => {
    const opening = !opened.has(key);
    // The row's details slide open or shut (spec 0018); turn changes open and close rows without motion.
    foldMotion(document.getElementById(`row-${id}`)?.closest(".init-group") ? null : document.getElementById(`row-${id}`), opening, () =>
      setOpened((o) => { const x = new Set(o); if (!x.delete(key)) x.add(key); return x; }));
    if (opening) setFocusAmount(id);
  };
  // Opening a row is almost always to change its HP: once it is shown, put the cursor in its amount box.
  const [focusAmount, setFocusAmount] = useState<string | null>(null);
  useEffect(() => {
    if (!focusAmount) return;
    document.getElementById(`amt-${focusAmount}`)?.focus();
    setFocusAmount(null);
  }, [focusAmount]);
  // After Move up / down, focus returns to the moved Combatant's ⋯ once the new order has landed (the save is async,
  // and moving a row's DOM node can drop its focus).
  const slots = slotsOf(enc);
  const [moved, setMoved] = useState<{ key: string; from: number } | null>(null);
  useEffect(() => {
    if (!moved) return;
    const now = slotsOf(enc);
    const at = now.findIndex((s) => slotKey(s) === moved.key);
    if (at === moved.from) return;
    setMoved(null);
    const lead = now[at]?.members[0];
    (document.getElementById(`group-${domKey(moved.key)}`) ?? (lead && document.getElementById(`row-${lead.id}`)))?.querySelector<HTMLElement>(".row-menu-trigger")?.focus();
  }, [enc, moved]);
  const [awarding, setAwarding] = useState(false);
  const [keepTokens, setKeepTokens] = useState(false);
  const [saving, setSaving] = useState(false);
  const turnFade = useTurnFade(); // the ember glow fades to the next row (instant under reduced motion)
  // A new active turn brings its row into view when it is out of sight (not the turn shown when the tracker opens).
  const [shownActive, setShownActive] = useState(enc.activeId);
  useEffect(() => {
    if (enc.activeId === shownActive) return;
    setShownActive(enc.activeId);
    const row = enc.activeId !== undefined ? document.getElementById(`row-${enc.activeId}`) : null;
    const el = row?.closest<HTMLElement>(".init-group") ?? row;
    if (el) scrollIntoViewIfHidden(el);
  }, [enc.activeId, shownActive]);
  const hasParty = enc.combatants.some((c) => c.kind === "party" && c.partyId);
  // Party HP is written back first; XP (if any) lands after, so its level-up sees the final HP.
  const finish = async (award: (() => Promise<void>) | null, keep = keepTokens) => {
    await writeBackPartyHp(enc.combatants);
    if (award) await award();
    await endEncounter(campaign.id, { keepTokens: keep });
  };
  const unrolled = enc.combatants.filter((c) => c.kind === "party" && c.initiative === undefined);
  const inFight = new Set(enc.combatants.flatMap((c) => (c.partyId ? [c.partyId] : [])));

  return (
    <div className="initiative">
      <div className="row init-head">
        <strong aria-live="polite">Round {enc.round}</strong>
        <button className="text-action" onClick={() => update(rewindTurn)} disabled={!n}>Previous turn</button>
        <button className="primary" onClick={() => update(advanceTurnWithConditions)} disabled={!n}>Next turn</button>
        <button className="text-action" onClick={rollMonsters} disabled={!enc.combatants.some((c) => c.kind === "monster")}>Roll monster initiative</button>
        <DefeatModeToggle enc={enc} update={update} />
        <SaveEncounterButton open={saving} onToggle={() => setSaving((v) => !v)} />
        {!awarding && <EndEncounterButton onEnd={(keep) => { setKeepTokens(keep); if (hasParty) setAwarding(true); else void finish(null, keep); }} />}
      </div>
      {saving && <SaveEncounterForm campaignId={campaign.id} enc={enc} onClose={() => setSaving(false)} />}
      {awarding && <AwardXpStep campaignId={campaign.id} enc={enc} onFinish={(a) => void finish(a)} onCancel={() => withViewTransition(() => setAwarding(false))} />}
      <ConditionNotices enc={enc} update={update} />
      {n === 0 && <p className="muted">Add combatants below.</p>}
      {unrolled.length > 0 && (
        <p className="init-missing row" role="status" aria-label="Missing initiative">
          <span>Enter initiative for</span>
          {unrolled.map((c) => <button key={c.id} className="text-action" onClick={() => document.getElementById(`init-${c.id}`)?.focus()}>{c.name}</button>)}
        </p>
      )}
      <ol className="init-list" aria-label="Initiative order">
        {slots.map((slot, i) => {
          const first = slot.members[0];
          const key = slotKey(slot);
          const moveItems: RowMenuItem[] = [
            ...(i > 0 ? [{ label: "Move up", disabled: !canMoveTie(enc, first.id, "up"), onSelect: () => { setMoved({ key, from: i }); update((e) => moveTie(e, first.id, "up")); } }] : []),
            ...(i < slots.length - 1 ? [{ label: "Move down", disabled: !canMoveTie(enc, first.id, "down"), onSelect: () => { setMoved({ key, from: i }); update((e) => moveTie(e, first.id, "down")); } }] : []),
          ];
          const collapsed = enc.activeId !== undefined && !slot.members.some((m) => m.id === enc.activeId) && !opened.has(key);
          // A grouped member can take its own initiative; a split-out one can rejoin while a copy is still grouped.
          const groupItems = (c: Combatant, member?: boolean): RowMenuItem[] => [
            ...(member ? [{ label: "Own initiative", onSelect: () => update((e) => splitFromGroup(e, c.id)) }] : []),
            ...(canRejoinGroup(enc, c.id) ? [{ label: "Rejoin group", onSelect: () => update((e) => rejoinGroup(e, c.id)) }] : []),
          ];
          const row = (c: Combatant, member?: boolean) => (
            <CombatantRow key={c.id} c={c} enc={enc} campaignId={campaign.id} update={update} turnFade={turnFade} enter={enter(c.id)}
              collapsed={collapsed} selected={c.id === selectedId} member={member} moveItems={member ? [] : moveItems} groupItems={groupItems(c, member)}
              onToggle={() => toggleOpen(key, first.id)} hpRoll={c.monsterId ? hpRolls[c.monsterId] : undefined} />
          );
          return slot.grouped
            ? <GroupRow key={domKey(key)} domId={domKey(key)} slot={slot} enc={enc} campaignId={campaign.id} update={update} turnFade={turnFade} collapsed={collapsed}
                onToggle={() => toggleOpen(key, first.id)} moveItems={moveItems}>{slot.members.map((m) => row(m, true))}</GroupRow>
            : row(first);
        })}
      </ol>
      <div className="init-side">
        <AddCombatants campaign={campaign} inFight={inFight} onAdd={addAll} />
        <EncounterDifficulty campaignId={campaign.id} enc={enc} />
      </div>
    </div>
  );
}

registerPanel({ id: "initiative-tracker", title: "Initiative", component: InitiativeTracker });
