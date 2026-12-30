import { useState } from 'react';
import { isDemo } from '../demo/demo';
import type { Song } from '../pack/schema';
import { RUSTY_SPEED, setState, workingSpeed, type Progress, type SectionState } from '../practice/progress';
import { canPlayAlong } from '../practice/queue';
import { chordNames } from '../song/chordPro';
import { materialOf } from '../song/material';
import { focusAfterAdding, progressOf, startRecord, type SongRecord } from '../storage/practiceStore';
import { ChordDiagrams } from './ChordDiagram';
import { capoText, dayText, Header, STATE_NAMES } from './parts';
import { go, href } from './route';
import { dayNow, useSongs } from './useSongs';

export function songChords(song: Song): string[] {
  return [...new Set(song.playOrder.flatMap((o) => chordNames(o.chordPro ?? '')))];
}

export const REMOVE_DEMO = 'Remove the demo? Its practice history goes too.';

export function AskPlayed({ song }: { song: Song }) {
  const { songs, updateRecord, updateSettings } = useSongs();
  async function answer(playedBefore: boolean) {
    if (!(await updateRecord(song.id, () => startRecord(song, playedBefore)))) return;
    await updateSettings((s) => ({ ...s, focusSongId: focusAfterAdding(song.id, s.focusSongId, songs) }));
  }
  return (
    <>
      <Header title={song.title} note={song.artist ?? undefined} back={href('library')} />
      <div className="body middle">
        <h2 className="huge">Have you played this before?</h2>
        <p>Yes marks every section rusty and starts it at {RUSTY_SPEED}% speed. No starts it as new, at 60%. You can change single sections later.</p>
        <div className="two">
          <button type="button" className="main" onClick={() => void answer(true)}>
            Yes
          </button>
          <button type="button" onClick={() => void answer(false)}>
            No
          </button>
        </div>
      </div>
    </>
  );
}

function progressText(progress: Progress, selfRated: boolean): string {
  if (progress.state === 'solid') return progress.due ? `Review ${dayText(progress.due)}` : '';
  if (!progress.lastPracticed) return 'Not practiced yet';
  return selfRated ? `Last practiced ${dayText(progress.lastPracticed)}` : `${workingSpeed(progress)}% speed`;
}

export function SongPage({ song, record }: { song: Song; record: SongRecord }) {
  const { settings, updateRecord, updateSettings, removeSong, removeDemo } = useSongs();
  const chords = songChords(song);
  const isFocus = settings.focusSongId === song.id;

  const changeSection = (id: string, state: SectionState) =>
    updateRecord(song.id, (r) => ({ ...r, sections: { ...r.sections, [id]: setState(progressOf(r, id), state, dayNow()) } }));

  async function remove() {
    if (isDemo(song.id)) {
      if (!window.confirm(REMOVE_DEMO)) return;
      await removeDemo();
      return go();
    }
    if (!window.confirm(`Remove "${song.title}" from this iPad? Your practice history is kept, in case you add it again.`)) return;
    await removeSong(song.id);
    go('library');
  }

  return (
    <>
      <Header title={song.title} note={song.artist ?? undefined} back={href('library')}>
        {canPlayAlong(song) && (
          <a className="button" href={href('play', song.id)}>
            Play along
          </a>
        )}
      </Header>
      <div className="body">
        <div className="columns">
          <section className="card" aria-label="Sections">
            <h2>Sections</h2>
            <ul className="list">
              {song.sections.map((section) => {
                const progress = progressOf(record, section.id);
                return (
                  <li key={section.id}>
                    <a className="open" href={href('song', song.id, 'practice', section.id)}>
                      {section.name}
                      <small>{progressText(progress, materialOf(song, section.id).selfRated)}</small>
                    </a>
                    <select
                      aria-label={`State of ${section.name}`}
                      value={progress.state}
                      onChange={(e) => void changeSection(section.id, e.target.value as SectionState)}
                    >
                      {STATE_NAMES.map(([value, name]) => (
                        <option key={value} value={value}>
                          {name}
                        </option>
                      ))}
                    </select>
                    <Notes songId={song.id} section={section} />
                  </li>
                );
              })}
            </ul>
          </section>
          <div className="stack">
            <Sound song={song} />
            {chords.length > 0 && (
              <section className="card" aria-label="Chords">
                <h2>Chords</h2>
                <ChordDiagrams names={chords} song={song} />
              </section>
            )}
            <button
              type="button"
              aria-pressed={isFocus}
              onClick={() => void updateSettings((s) => ({ ...s, focusSongId: isFocus ? null : song.id }))}
            >
              {isFocus ? 'This is your focus song' : 'Make this my focus song'}
            </button>
            <button type="button" className="text" onClick={() => void remove()}>
              Remove from this iPad
            </button>
          </div>
        </div>
      </div>
    </>
  );
}

function Notes({ songId, section }: { songId: string; section: Song['sections'][number] }) {
  const { updateRecord } = useSongs();
  const [text, setText] = useState(section.notes ?? '');
  return (
    <details>
      <summary>{section.notes ? `Notes: ${section.notes}` : 'Add notes'}</summary>
      <textarea
        aria-label={`Notes for ${section.name}`}
        rows={2}
        value={text}
        onChange={(e) => {
          const notes = e.target.value;
          setText(notes);
          void updateRecord(songId, (r) => ({ ...r, edits: { ...r.edits, notes: { ...r.edits.notes, [section.id]: notes } } }));
        }}
      />
    </details>
  );
}

function Sound({ song }: { song: Song }) {
  const { updateRecord } = useSongs();
  const [amp, setAmp] = useState({
    slot: song.amp?.slot ?? null,
    preset: song.amp?.preset ?? '',
    settings: song.amp?.settings ?? '',
  });

  function change(next: Partial<typeof amp>) {
    const all = { ...amp, ...next };
    setAmp(all);
    const saved = { slot: all.slot, preset: all.preset.trim() || null, settings: all.settings.trim() || null };
    const isBlank = !saved.slot && !saved.preset && !saved.settings;
    void updateRecord(song.id, (r) => ({ ...r, edits: { ...r.edits, amp: isBlank ? null : saved } }));
  }

  return (
    <section className="card" aria-label="Sound">
      <h2>Sound</h2>
      <p>
        {song.tuning.name}. {capoText(song.capo)}.
      </p>
      <div className="fields">
        <label>
          Amp slot
          <select value={amp.slot ?? ''} onChange={(e) => change({ slot: Number(e.target.value) || null })}>
            <option value="">None</option>
            {[1, 2, 3, 4].map((slot) => (
              <option key={slot}>{slot}</option>
            ))}
          </select>
        </label>
        <label>
          Preset
          <input value={amp.preset} onChange={(e) => change({ preset: e.target.value })} />
        </label>
      </div>
      <label>
        Settings
        <textarea rows={2} value={amp.settings} onChange={(e) => change({ settings: e.target.value })} />
      </label>
    </section>
  );
}
