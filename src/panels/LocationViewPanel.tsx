import { useState } from "react";
import type { PanelProps } from "./registry";
import {
  LOCATION_TYPES, deleteLocation, locationTypeOf, selectLocation, setLocationStarred, setNpcLocation, updateLocation,
  useLocations, useSelectedLocationId, type Location, type LocationType,
} from "../storage/locations";
import { selectNpc, useNpcs } from "../storage/npcs";
import { Loading } from "../ui/PanelStates";
import { GUARD } from "../ui/unsaved";
import RowMenu from "../ui/RowMenu";
import { withViewTransition } from "../theme/motion";

function LocationForm({ loc, onDone }: { loc: Location; onDone: () => void }) {
  const [name, setName] = useState(loc.name);
  const [notes, setNotes] = useState(loc.notes);
  const [type, setType] = useState<LocationType>(locationTypeOf(loc).id);
  return (
    <form {...GUARD} className="npc-form" onSubmit={(e) => {
      e.preventDefault();
      if (!name.trim()) return;
      void updateLocation(loc.id, { name: name.trim(), notes, type }).then(onDone);
    }}>
      <label><span className="muted">Name</span><input value={name} onChange={(e) => setName(e.target.value)} /></label>
      <label><span className="muted">Type</span>
        <select value={type} onChange={(e) => setType(e.target.value as LocationType)}>
          {LOCATION_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
        </select>
      </label>
      <label><span className="muted">Notes</span><textarea rows={5} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
      <div className="row end">
        <button type="button" className="text-action" onClick={onDone}>Cancel</button>
        <button type="submit" className="primary">Save</button>
      </div>
    </form>
  );
}

interface Shared {
  editing: string | null; setEditing: (id: string | null) => void;
  deleting: string | null; setDeleting: (id: string | null) => void;
}

/** The selected Location, its form, and the Delete confirm (opened here or from a list row's Row menu). */
export function LocationView({ campaign, editing, setEditing, deleting, setDeleting }: PanelProps & Shared) {
  const locations = useLocations(campaign.id);
  const npcs = useNpcs(campaign.id);
  const selected = useSelectedLocationId(campaign.id);
  const [toLink, setToLink] = useState("");

  if (!locations || !npcs) return <Loading />;
  const doomed = locations.find((l) => l.id === deleting);
  const confirm = doomed && (
    <div className="backdrop">
      <div role="dialog" aria-modal="true" aria-labelledby="del-loc-title" className="dialog">
        <h2 id="del-loc-title">Delete "{doomed.name}"?</h2>
        <p>Its NPCs stay, keeping "{doomed.name}" as a free-text location tag.</p>
        <div className="row end">
          <button className="text-action" onClick={() => withViewTransition(() => setDeleting(null))}>Cancel</button>
          <button className="danger" onClick={() => {
            withViewTransition(() => setDeleting(null));
            if (selected === doomed.id) selectLocation(campaign.id, null);
            if (editing === doomed.id) setEditing(null);
            void deleteLocation(doomed.id);
          }}>Delete location</button>
        </div>
      </div>
    </div>
  );
  const loc = locations.find((l) => l.id === selected);
  if (!loc) return <>{confirm}<p className="muted">Select a location, or add a new one.</p></>;
  if (editing === loc.id) return <>{confirm}<LocationForm loc={loc} onDone={() => setEditing(null)} /></>;

  const here = npcs.filter((n) => n.locationId === loc.id);
  const others = npcs.filter((n) => n.locationId !== loc.id);
  return (
    <article className="npc-view location-view">
      <div className="row">
        <h3 className="grow">{loc.name}</h3>
        <span className="muted">{locationTypeOf(loc).label}</span>
        <button className="text-action star" aria-pressed={!!loc.starred} aria-label={`${loc.starred ? "Unstar" : "Star"} ${loc.name}`}
          onClick={() => void setLocationStarred(loc.id, !loc.starred)}>
          <span aria-hidden="true">{loc.starred ? "★" : "☆"}</span> {loc.starred ? "Starred" : "Star"}
        </button>
        <button className="text-action" onClick={() => setEditing(loc.id)}>Edit</button>
        <button className="text-action danger" onClick={() => setDeleting(loc.id)}>Delete</button>
      </div>
      <h4>Notes</h4>
      {loc.notes.trim() ? <p className="location-notes">{loc.notes}</p> : <p className="muted">No notes.</p>}
      <h4>NPCs here</h4>
      {here.length === 0 ? <p className="muted">No NPCs linked here.</p> : (
        <ul className="npc-items">
          {here.map((n) => (
            <li key={n.id} className="item-row">
              <button className="text-action title npc-item" onClick={() => selectNpc(campaign.id, n.id)}>{n.name || "Unnamed"}</button>
              <RowMenu label={`Actions for ${n.name || "Unnamed"}`} items={[
                { label: "Unlink", onSelect: () => void setNpcLocation(n.id, null) },
              ]} />
            </li>
          ))}
        </ul>
      )}
      {others.length > 0 && (
        <div className="row">
          <select className="grow" aria-label="NPC to link here" value={toLink} onChange={(e) => setToLink(e.target.value)}>
            <option value="">Choose an NPC</option>
            {others.map((n) => <option key={n.id} value={n.id}>{n.name || "Unnamed"}</option>)}
          </select>
          <button className="text-action" disabled={!toLink} onClick={() => { void setNpcLocation(toLink, loc); setToLink(""); }}>Link NPC</button>
        </div>
      )}
      {confirm}
    </article>
  );
}
