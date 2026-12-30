import { useRef, useState } from 'react';
import { readPack } from '../pack/packFile';
import { go } from './route';
import { OUT_OF_SPACE, useSongs } from './useSongs';

export function AddSong({ isMain = true }: { isMain?: boolean }) {
  const { savePack } = useSongs();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);

  async function add(file: File) {
    setBusy(true);
    setMessage('');
    try {
      const result = readPack(new Uint8Array(await file.arrayBuffer()));
      if (!result.ok) return setMessage(result.message);
      const { pack } = result;
      let saved = await savePack(pack, false);
      if (saved === 'exists') {
        if (!window.confirm(`Replace "${pack.song.title}"? Your practice history is kept.`)) return setMessage('Nothing was changed.');
        saved = await savePack(pack, true);
      }
      if (saved === 'storage-full') return setMessage(OUT_OF_SPACE);
      go('song', pack.song.id);
    } catch {
      setMessage("That file couldn't be added. Nothing was changed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="add">
      <button type="button" className={isMain ? 'main' : undefined} disabled={busy} onClick={() => input.current?.click()}>
        {busy ? 'Adding…' : 'Add song'}
      </button>
      <input
        ref={input}
        type="file"
        accept=".zip,application/zip"
        aria-label="Song pack"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void add(file);
        }}
      />
      <p role="status">{message}</p>
    </div>
  );
}
