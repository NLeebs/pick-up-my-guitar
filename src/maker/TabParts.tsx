import { useMemo, useState } from 'react';
import { TabView } from '../tab/TabView';
import { renameSection } from './draft';
import type { StepProps } from './fields';
import type { LoadedTab } from './files';
import { addStart, markersOf, removeStart, rereadTab } from './tabMaterial';

export function TrackPicker({ draft, onChange, tab }: StepProps & { tab: LoadedTab }) {
  if (tab.tracks.length < 2) return null;
  return (
    <label className="track-picker">
      Guitar track in the tab
      <select
        value={draft.tab!.trackIndex}
        onChange={(e) => onChange((d) => rereadTab(d, tab.score, { trackIndex: Number(e.target.value) }))}
      >
        {tab.tracks.map(({ index, name }) => (
          <option key={index} value={index}>
            {index + 1}. {name || 'Guitar'}
          </option>
        ))}
      </select>
    </label>
  );
}

/** Shows the tab, and lets the owner say where each part starts by clicking bars. */
export function TabParts({ draft, onChange, tab }: StepProps & { tab: LoadedTab }) {
  const [editing, setEditing] = useState<{ bar: number; name: string } | null>(null);
  const labels = useMemo(() => new Map(markersOf(draft).map(({ bar, name }) => [bar, name])), [draft]);
  const current = editing && labels.get(editing.bar);

  function close() {
    const bar = editing?.bar;
    setEditing(null);
    requestAnimationFrame(() => document.getElementById(`tab-bar-${bar}`)?.focus({ preventScroll: true }));
  }

  function save() {
    if (!editing) return;
    const { bar } = editing;
    const name = editing.name.trim();
    if (!name) return;
    if (current === undefined) {
      onChange((d) => addStart(d, tab.score, bar, name));
    } else if (name !== current) {
      const same = (text: string) => text.toLowerCase() === current!.toLowerCase();
      const taken = draft.sections.find((s) => s.name.toLowerCase() === name.toLowerCase() && !same(s.name));
      if (taken && !window.confirm(`There is already a part named ${taken.name}. Make these two the same part?`)) return;
      onChange((d) => {
        const section = d.sections.find((s) => same(s.name));
        return section ? renameSection(d, section.id, name) : d;
      });
    }
    close();
  }

  return (
    <>
      <h3>Where each part starts</h3>
      <p className="soft">Click a bar to start a part there. Click a named one to rename or remove it.</p>
      {editing && (
        <form
          className="row start-form"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Escape') close();
          }}
        >
          <label className="grow">
            Name of the part starting at bar {editing.bar + 1}
            <input
              key={editing.bar}
              autoFocus
              onFocus={(e) => e.currentTarget.select()}
              list="maker-part-names"
              value={editing.name}
              onChange={(e) => setEditing({ ...editing, name: e.target.value })}
            />
          </label>
          <datalist id="maker-part-names">
            {draft.sections.map((s) => (
              <option key={s.id} value={s.name} />
            ))}
          </datalist>
          <button type="submit" className="go" disabled={!editing.name.trim()}>
            {current === undefined ? 'Start a part here' : 'Rename'}
          </button>
          {current !== undefined && editing.bar > 0 && (
            <button
              type="button"
              onClick={() => {
                onChange((d) => removeStart(d, tab.score, editing.bar));
                close();
              }}
            >
              Join to the part before
            </button>
          )}
          <button type="button" onClick={close}>
            Cancel
          </button>
        </form>
      )}
      <div className="tab-box">
        <TabView
          score={tab.score}
          trackIndex={draft.tab!.trackIndex}
          labels={labels}
          onBarClick={(bar) => setEditing({ bar, name: labels.get(bar) ?? '' })}
        />
      </div>
    </>
  );
}
