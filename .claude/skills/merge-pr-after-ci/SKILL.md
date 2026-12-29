---
name: merge-pr-after-ci
description: Use when the user asks to watch a pull request's checks and merge it when it goes green, then clean up branches, update local main and watch the production deploy for this project (pick-up-my-guitar on GitHub + Vercel).
---

# Merge a PR after CI

The user invoking this skill (or asking for this flow) is the go-ahead to merge **this one PR once every required check is green**. It is not a go-ahead to merge on red, to push fixes or to change Vercel settings.

**Never use `gh` or SSH for this repo.** On this computer both are signed in to a different account. Use `git` over HTTPS (signed in as NLeebs), GitHub's public API without a login, and `npm run vercel --`.

## 1. Find the PR

- `git status -sb`: clean, and no `ahead`. Push the branch if it is ahead.
- `git config user.email` must be the NLeebs `users.noreply.github.com` address.
- Find the PR for this commit without spending API calls:

  ```bash
  git fetch origin; git ls-remote origin 'refs/pull/*/head' | grep "$(git rev-parse HEAD)"
  ```

- No match → there is no PR. Give the user `https://github.com/NLeebs/pick-up-my-guitar/compare/main...<branch>?quick_pull=1` to open it in their browser. Wait for them; do not merge without one.
- `curl -s https://api.github.com/repos/NLeebs/pick-up-my-guitar/pulls/<n>`: stop and report if `draft` is true, `state` is not `open`, `base.ref` is not `main`, or `mergeable` is `false` (`null` means GitHub is still working it out; ask again).

## 2. Watch the PR's checks

Run in the background (`run_in_background: true`) and wait for the notification; do not poll:

```bash
node .claude/skills/merge-pr-after-ci/wait-for-checks.mjs <full head sha>
```

Exit 0 is green, 1 is a failure, 2 is gave up waiting (neither green nor red: find out why).

| Check | Required | Notes |
|---|---|---|
| checks | yes | song-file check, typecheck, tests, build; under 1 min |
| Vercel | yes | preview deploy, about 20 s; runs the same steps again |

## 3. If any check fails: report, don't merge

- **checks:** the logs need a login. Run `npm run check-content`, `npm run typecheck`, `npm test` and `npm run build` locally to find the failure. If all pass here, ask the user for the failing lines from the check's page.
- **Vercel:** `npm run vercel -- inspect <deployment url> --logs`.

Report the failing step, the error lines and your diagnosis (code bug, flake or service problem). Never merge with a failed or pending check, and do not push a fix without asking.

## 4. Merge, clean up branches and update local main

Cleanup is part of the job: the user expects to come back to a repo with only `main`, matching `origin/main`.

```bash
git switch main && git pull --ff-only
git merge --no-ff <checked head sha> -m "Merge pull request #<n>: <PR title>"   # merge commit, never squash/rebase
git push origin main
```

If `main` had moved since the checks ran, stop before pushing: run the four local checks from step 3 on the merged result first. If the push is refused, stop and report; never force it.

GitHub marks the PR as merged by itself once `main` holds its commits. Confirm `"merged": true` from the pulls API **before** deleting the branch, then:

1. **Remote branch.** `git push origin --delete <branch>`, then `git fetch --prune`.
2. **Local branch.** `git branch -d <branch>`. Never `-D`.
3. **Worktrees.** For each `git worktree list` entry on a merged branch: `git worktree remove <path>`.
4. **Other merged branches.** Delete those in `git branch --merged main`, except `main`. Leave unmerged ones alone, but name them in the report.

Verify: `git branch -a` shows only `main` (plus any reported), and `git status -sb` shows `## main...origin/main` with no ahead/behind.

## 5. Watch main's checks and the production deploy

Run `wait-for-checks.mjs` again in the background, with the merge commit's full sha. Then confirm production is that build:

```bash
npm run vercel -- inspect https://pick-up-my-guitar.vercel.app      # target production, status Ready, created just now
```

A failure after the merge is reported exactly like step 3.

## 6. Smoke-test production

```bash
for p in / /sw.js /manifest.webmanifest /soundfont/default.sf3; do echo "$p $(curl -s -o /dev/null -w '%{http_code} %{content_type}' "https://pick-up-my-guitar.vercel.app$p")"; done
```

Expect 200 for all four, and only `/` as `text/html`. Also check that something this PR changed is in the live files: fetch the script names listed in `/sw.js` and search them.

An installed copy of the app updates on its second opening while online. Tell the user this if they are about to check on the iPad.

## 7. Report

One message, in this order:
1. Merged as `<sha>` (PR link), or not merged and why.
2. Each failed check with its cause (or "all checks green").
3. Branch cleanup: branches deleted by name, any left, and local `main` matching `origin/main`.
4. Main's checks, the deploy and the smoke test.
5. Anything the user must do.

Then update the project memory if the merge changed something the repo itself doesn't record.

## Common mistakes

| Mistake | Instead |
|---|---|
| Reaching for `gh` | It is the wrong account here; use git and the public API |
| Polling the API by hand | 60 calls an hour without a login; use the script |
| Deleting the branch before the PR shows merged | GitHub may close the PR as unmerged |
| Squash-merging | `--no-ff` (the repo uses merge commits) |
| Deleting an unmerged branch to "tidy up" | Only `git branch -d`; report the others |
