// Waits until both required checks on a commit finish. Reads GitHub's public API, so it needs no login.
// Usage: node wait-for-checks.mjs <full commit sha>    Exit: 0 all green, 1 something failed, 2 gave up waiting
const REPO = 'https://api.github.com/repos/NLeebs/pick-up-my-guitar';
const sha = process.argv[2];
if (!/^[0-9a-f]{40}$/.test(sha ?? '')) {
  console.error('Give the full 40-character commit sha');
  process.exit(2);
}

async function get(path) {
  const response = await fetch(`${REPO}/commits/${sha}/${path}`, { headers: { 'User-Agent': 'wait-for-checks' } });
  if (!response.ok) throw new Error(`GitHub answered ${response.status}`);
  return response.json();
}

let last = 'no answer yet';
// Two calls a round. GitHub allows 60 an hour without a login, so 20 rounds is the most that is safe.
for (let round = 0; round < 20; round++) {
  if (round > 0) await new Promise((resolve) => setTimeout(resolve, 30_000));
  try {
    const [runs, statuses] = await Promise.all([get('check-runs'), get('status')]);
    const ci = runs.check_runs.filter((run) => run.name === 'checks');
    const vercel = statuses.statuses.find((status) => status.context === 'Vercel');
    const ciState = ci.length === 0 || ci.some((run) => run.status !== 'completed')
      ? 'pending'
      : ci.every((run) => run.conclusion === 'success') ? 'success' : 'failure';
    const vercelState = vercel?.state ?? 'pending';
    last = `checks: ${ciState}, Vercel: ${vercelState}`;
    const states = [ciState, vercelState];
    if (states.includes('pending')) continue;
    console.log(last, ...ci.map((run) => run.html_url), vercel.target_url);
    process.exit(states.every((state) => state === 'success') ? 0 : 1);
  } catch (error) {
    last = String(error);
  }
}
console.log(`Gave up waiting. Last seen: ${last}`);
process.exit(2);
