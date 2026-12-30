import { useState } from 'react';
import type { Song } from '../pack/schema';
import { progressOf } from '../storage/practiceStore';
import { AddSong } from './AddSong';
import { TryDemo } from './DemoCard';
import { Header } from './parts';
import { href } from './route';
import { useSongs } from './useSongs';

/** Without capitals or accents, so "beyonce" finds "Beyoncé". */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function matches(song: Pick<Song, 'title' | 'artist'>, search: string): boolean {
  return plain(`${song.title} ${song.artist ?? ''}`).includes(plain(search.trim()));
}

export function Library() {
  const { songs, records } = useSongs();
  const [search, setSearch] = useState('');
  const found = songs.filter((song) => matches(song, search));
  return (
    <>
      <Header title="Songs" back={href()}>
        <a className="button" href={href('backup')}>
          Backup
        </a>
        <AddSong />
      </Header>
      <div className="body">
        {songs.length === 0 ? (
          <>
            <p>No songs yet. Make a song pack on your computer, save it to iCloud Drive, then add it here.</p>
            <TryDemo />
          </>
        ) : (
          <>
            <input
              type="search"
              aria-label="Search songs"
              placeholder="Search title or artist"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            {found.length === 0 && <p>No song matches “{search}”.</p>}
            <ul className="list">
              {found.map((song) => {
                const record = records.get(song.id);
                const solid = record && song.sections.filter((s) => progressOf(record, s.id).state === 'solid').length;
                return (
                  <li key={song.id}>
                    <a className="open" href={href('song', song.id)}>
                      {song.title}
                      {song.artist && <small>{song.artist}</small>}
                    </a>
                    <span>{song.tuning.name}</span>
                    <span className="soft count">
                      {record ? `${solid} of ${song.sections.length} solid` : 'Have you played this before?'}
                    </span>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </>
  );
}
