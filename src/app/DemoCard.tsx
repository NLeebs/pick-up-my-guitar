import { useState } from 'react';
import { go } from './route';
import { useSongs } from './useSongs';

export const REMOVE_DEMO = 'Remove the demo? Its practice history goes too.';

/** Shown while there are no songs. */
export function TryDemo() {
  const { addDemo } = useSongs();
  const [busy, setBusy] = useState(false);

  async function add() {
    setBusy(true);
    if (await addDemo()) go();
    setBusy(false);
  }

  return (
    <section className="card today" aria-label="Demo">
      <div>
        <h2>Try it now</h2>
        <p>An original 12-bar blues. No account, and nothing leaves this device.</p>
      </div>
      <button type="button" className="main" disabled={busy} onClick={() => void add()}>
        Try the demo
      </button>
    </section>
  );
}

/** Shown on Today while the demo is on the device. */
export function DemoNote() {
  const { removeDemo } = useSongs();
  return (
    <p className="row note">
      <span className="grow">This is the demo. It starts partway through learning, so there is something to practice.</span>
      <button type="button" onClick={() => window.confirm(REMOVE_DEMO) && void removeDemo()}>
        Remove the demo
      </button>
    </p>
  );
}
