import { useRef, useState } from 'react';
import { isDemo } from '../demo/demo';
import { readBackup, writeBackup } from '../storage/backup';
import { dayText, Header } from './parts';
import { href } from './route';
import { dayNow, useSongs } from './useSongs';

/** Cancelled when the person closed the share sheet without choosing anything. */
async function handOver(fileName: string, text: string): Promise<'saved' | 'cancelled' | 'failed'> {
  const file = new File([text], fileName, { type: 'application/json' });
  // Downloads from a home screen app are unreliable on an iPad. The share sheet has "Save to Files".
  if (navigator.canShare?.({ files: [file] }) && navigator.maxTouchPoints > 0) {
    try {
      await navigator.share({ files: [file] });
      return 'saved';
    } catch (error) {
      return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'failed';
    }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = fileName;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  return 'saved';
}

export function Backup() {
  const { records, settings, updateSettings, restore } = useSongs();
  const input = useRef<HTMLInputElement>(null);
  const [message, setMessage] = useState('');

  async function backUp() {
    const today = dayNow();
    const { fileName, text } = writeBackup([...records.values()], settings, today);
    const result = await handOver(fileName, text);
    if (result === 'cancelled') return setMessage('Nothing was saved.');
    if (result === 'failed') return setMessage("The backup couldn't be saved. Try again.");
    await updateSettings((s) => ({ ...s, lastBackup: today }));
    setMessage(`Backed up as ${fileName}.`);
  }

  async function read(file: File) {
    const result = readBackup(await file.text());
    if (!result.ok) return setMessage(result.message);
    if (!window.confirm(`Replace your practice history with the backup from ${dayText(result.madeOn)}?`)) {
      return setMessage('Nothing was changed.');
    }
    try {
      await restore(result.records, result.settings);
      setMessage(`Restored the backup from ${dayText(result.madeOn)}.`);
    } catch {
      setMessage("The backup couldn't be restored. Nothing was changed.");
    }
  }

  return (
    <>
      <Header title="Backup" back={href('library')} />
      <div className="body">
        <section className="card" aria-label="Back up">
          <h2>Back up</h2>
          <p>Saves your speeds, review dates, amp changes and notes to one file. Song packs aren't included, so keep those files yourself.</p>
          <p className="soft">{settings.lastBackup ? `Last backup: ${dayText(settings.lastBackup)}` : 'No backup yet'}</p>
          <button type="button" className="main" disabled={[...records.keys()].every(isDemo)} onClick={() => void backUp()}>
            Back up
          </button>
        </section>
        <section className="card" aria-label="Restore">
          <h2>Restore</h2>
          <p>Reads a backup file, and asks before replacing anything.</p>
          <button type="button" onClick={() => input.current?.click()}>
            Choose a backup file
          </button>
          <input
            ref={input}
            type="file"
            accept=".json,application/json"
            aria-label="Backup file"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void read(file);
            }}
          />
        </section>
        <p role="status">{message}</p>
      </div>
    </>
  );
}
