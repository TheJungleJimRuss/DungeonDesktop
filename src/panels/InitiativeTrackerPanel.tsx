import { useEffect, useMemo, useState, type FormEvent } from "react";
import { registerPanel, type PanelProps } from "./registry";
import { requestRoll } from "../dice/roller";
import { loadMonsters, type Monster } from "../srd/monsters";
import { buildIndex, search } from "../srd/search";
import { currentHpOf, listParty, writeBackPartyHp, type PartyMember } from "../storage/party";
import { monsterFromEntry, useCustomEntries } from "../storage/customEntries";
import { endEncounter, saveEncounter, startEncounter, useActiveEncounter } from "../storage/encounters";
import { useMaps } from "../storage/maps";
import { DefeatModeToggle, HpBar, HpControls, HpStateText, rowStateClass, useHpRolls } from "./HpControls";
import { useChangeVersion } from "../sync/changeBus";
import { CombatExtras, LairRow, monsterCombatants } from "./CombatExtras";
import { ConditionControls, ConditionNotices, ConditionSummary } from "./ConditionControls";
import { advanceTurnWithConditions } from "../combat/conditions";
import AwardXpStep from "./AwardXpStep";
import AddNpcCombatants from "./AddNpcCombatants";
import AddSelect from "./AddSelect";
import EncounterDifficulty from "./EncounterDifficulty";
import { useTurnFade } from "../theme/motion";
import { pickCombatant, useCombatPick } from "../combat/combatSelection";
import { SaveEncounterButton, SaveEncounterForm, SavedEncounterList } from "./SavedEncounters";
import {
  abilityMod, addCombatant, maxHpOf, moveTie, removeCombatant, rewindTurn, setInitiative,
  type Encounter, type NewCombatant,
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
            <li key={m.id}><button onClick={() => addMonster(m)} aria-label={`Add ${m.name}`}>{copies > 1 ? `${copies} × ${m.name}` : m.name}</button>{" "}
              <span className="muted">CR {m.cr} · HP {m.hp}</span></li>
          ))}
        </ul>
      )}
      <form className="row" onSubmit={submitAdhoc} aria-label="Add ad-hoc combatant">
        <input aria-label="Ad-hoc name" placeholder="Name" value={adhoc.name} onChange={(e) => setAdhoc({ ...adhoc, name: e.target.value })} />
        <input aria-label="Ad-hoc initiative" type="number" placeholder="Init" value={adhoc.init} onChange={(e) => setAdhoc({ ...adhoc, init: e.target.value })} />
        <input aria-label="Ad-hoc HP" type="number" placeholder="HP" value={adhoc.hp} onChange={(e) => setAdhoc({ ...adhoc, hp: e.target.value })} />
        <button type="submit">Add ad-hoc</button>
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
  if (!asking) return <button className="danger" onClick={() => { setKeep(false); setAsking(true); }}>End encounter</button>;
  return (
    <span className="confirm-inline" role="group" aria-label="Confirm end encounter">
      <span>End encounter? Order, HP and conditions are cleared (party HP is kept).</span>
      <label><input type="checkbox" checked={keep} onChange={(e) => setKeep(e.target.checked)} /> Keep its tokens on the map</label>
      <button className="danger" autoFocus onClick={() => { setAsking(false); onEnd(keep); }}>Yes, end it</button>
      <button onClick={() => setAsking(false)}>Keep fighting</button>
    </span>
  );
}

function Tracker({ campaign, enc }: { campaign: PanelProps["campaign"]; enc: Encounter }) {
  const update = (fn: (e: Encounter) => Encounter) => void saveEncounter(fn(enc));
  const rollMonsters = () => update((e) => e.combatants.reduce((acc, c) => {
    if (c.kind !== "monster") return acc;
    const r = requestRoll(`1d20${c.dexMod < 0 ? "-" : "+"}${Math.abs(c.dexMod)}`);
    return r.ok ? setInitiative(acc, c.id, r.total) : acc;
  }, e));
  const addAll = (list: NewCombatant[]) => update((e) => list.reduce(addCombatant, e));
  const n = enc.combatants.length;
  const hpRolls = useHpRolls(campaign.id);
  const pick = useCombatPick(campaign.id);
  const selectedId = pick && pick.activeId === enc.activeId ? pick.combatantId : undefined;
  const [opened, setOpened] = useState<Set<string>>(new Set());
  const toggleOpen = (id: string) => {
    const opening = !opened.has(id);
    setOpened((o) => { const x = new Set(o); if (!x.delete(id)) x.add(id); return x; });
    if (opening) setFocusAmount(id);
  };
  // Opening a row is almost always to change its HP: once it is shown, put the cursor in its amount box.
  const [focusAmount, setFocusAmount] = useState<string | null>(null);
  useEffect(() => {
    if (!focusAmount) return;
    document.getElementById(`amt-${focusAmount}`)?.focus();
    setFocusAmount(null);
  }, [focusAmount]);
  const [awarding, setAwarding] = useState(false);
  const [keepTokens, setKeepTokens] = useState(false);
  const [saving, setSaving] = useState(false);
  const turnFade = useTurnFade(); // the ember glow fades to the next row (instant under reduced motion)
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
        <button onClick={() => update(rewindTurn)} disabled={!n}>Previous turn</button>
        <button className="primary" onClick={() => update(advanceTurnWithConditions)} disabled={!n}>Next turn</button>
        <button onClick={rollMonsters} disabled={!enc.combatants.some((c) => c.kind === "monster")}>Roll monster initiative</button>
        <DefeatModeToggle enc={enc} update={update} />
        <SaveEncounterButton open={saving} onToggle={() => setSaving((v) => !v)} />
        {!awarding && <EndEncounterButton onEnd={(keep) => { setKeepTokens(keep); if (hasParty) setAwarding(true); else void finish(null, keep); }} />}
      </div>
      {saving && <SaveEncounterForm campaignId={campaign.id} enc={enc} onClose={() => setSaving(false)} />}
      {awarding && <AwardXpStep campaignId={campaign.id} enc={enc} onFinish={(a) => void finish(a)} />}
      <ConditionNotices enc={enc} update={update} />
      {n === 0 && <p className="muted">Add combatants below.</p>}
      {unrolled.length > 0 && (
        <p className="init-missing row" role="status" aria-label="Missing initiative">
          <span>Enter initiative for</span>
          {unrolled.map((c) => <button key={c.id} className="link" onClick={() => document.getElementById(`init-${c.id}`)?.focus()}>{c.name}</button>)}
        </p>
      )}
      <ol className="init-list" aria-label="Initiative order">
        {enc.combatants.map((c, i) => {
          const active = c.id === enc.activeId;
          const collapsed = enc.activeId !== undefined && !active && !opened.has(c.id);
          const tieUp = i > 0 && c.initiative !== undefined && enc.combatants[i - 1].initiative === c.initiative;
          const tieDown = i < n - 1 && c.initiative !== undefined && enc.combatants[i + 1].initiative === c.initiative;
          return (
            <li key={c.id} aria-label={c.name} aria-current={active ? "true" : undefined} style={turnFade} className={(active ? "init-row active" : "init-row") + (collapsed ? " collapsed" : "") + (c.id === selectedId ? " selected" : "") + rowStateClass(c)}>
              <div className="init-top">
                <InitiativeInput id={c.id} name={c.name} value={c.initiative} needsRoll={c.kind === "party" && c.initiative === undefined}
                  onCommit={(v) => update((e) => setInitiative(e, c.id, v))} />
                {enc.activeId !== undefined && !active
                  ? <button className="name name-toggle" aria-label={`${collapsed ? "Expand" : "Collapse"} ${c.name}`} aria-expanded={!collapsed} onClick={() => toggleOpen(c.id)}>
                      {c.name} <span className="muted" aria-hidden="true">{collapsed ? "▸" : "▾"}</span>
                    </button>
                  : <span className="name">{c.name}</span>}
                {collapsed && <ConditionSummary c={c} />}
                {c.kind !== "lair" && (
                  <span className="init-vitals">
                    {collapsed && <span className="init-hp">{c.hp}/{maxHpOf(c)} HP<HpStateText c={c} /></span>}
                    <HpBar hp={c.hp} max={maxHpOf(c)} party={c.kind === "party"} />
                  </span>
                )}
                <span className="init-tools">
                  <button aria-label={`Move ${c.name} up`} disabled={!tieUp} onClick={() => update((e) => moveTie(e, c.id, "up"))}>↑</button>
                  <button aria-label={`Move ${c.name} down`} disabled={!tieDown} onClick={() => update((e) => moveTie(e, c.id, "down"))}>↓</button>
                </span>
                <span className="init-meta">
                  <span className={"init-kind kind-" + c.kind}>{c.kind === "party" ? "Party" : c.kind === "monster" ? "Monster" : c.kind === "lair" ? "Lair" : "Ad-hoc"}</span>
                  {active && <span className="init-turn">Active turn</span>}
                  {c.id === selectedId && <span className="init-selected">Selected</span>}
                  <span className="init-spacer" />
                  <button aria-label={`Show ${c.name} Stat Block`} onClick={() => pickCombatant(campaign.id, { combatantId: c.id, activeId: enc.activeId })}>Stat Block</button>
                </span>
              </div>
              <div className="init-details" hidden={collapsed}>
                {c.kind === "lair" ? <LairRow c={c} round={enc.round} update={update} /> : (<>
                  <HpControls c={c} update={update} hpRoll={c.monsterId ? hpRolls[c.monsterId] : undefined} />
                  <CombatExtras c={c} update={update} />
                </>)}
                <ConditionControls c={c} update={update} />
                <div className="init-actions">
                  <button className="danger" aria-label={`Remove ${c.name}`} onClick={() => update((e) => removeCombatant(e, c.id))}>Remove</button>
                </div>
              </div>
            </li>
          );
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
