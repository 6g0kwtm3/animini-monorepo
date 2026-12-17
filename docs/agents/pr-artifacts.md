# Pull Request Artifacts

Evidence for a pull request — before/after screenshots, Playwright results, a review summary — belongs in the pull request's **Artifacts** tab, not in the body or a conversation comment. The body cannot reference a local image at all (it needs a public URL first), and a comment scrolls away, gets retyped by each agent, and cannot be read back as a set.

An artifact is a Markdown or HTML document attached to one pull request and pinned to a commit, with attached images hosted by GitHub. Publishing under a name that already exists replaces that artifact with a new version, so "re-run CI, refresh the evidence" updates in place instead of piling up near-duplicates.

## Preview gate

Pull request artifacts are in public preview. Each account must enable **Feature preview → Pull Request Artifacts** once; until then the API answers and the tab is absent.

## Publishing

The `gh-pr-artifact` extension is the supported path:

```bash
gh extension install github/gh-pr-artifact   # once per machine
gh pr-artifact publish <pr> report.md#<name> --attach ./shot.png
```

- `report.md#<name>` publishes the file under the chosen name; without `#<name>` the artifact is named after the file. A `.html` file becomes an `embedded_html` document, everything else `generic`.
- `--attach <file>` uploads each image or video and rewrites the matching relative path in the document to a `https://github.com/user-attachments/assets/<uuid>` URL, so the document refers to its own images. Pass the path exactly as the document writes it.
- The version is associated with the pull request's head commit unless `--commit <oid>` says otherwise.
- A name is letters, digits and the separators space, dot, underscore and hyphen. Anything else fails the request with a regex error, even in an explicit `#<name>`; use a separator instead of a comma. An artifact's type cannot change, so republishing a different type under an existing name fails.

REST does the text half of the job without the extension, under `Pull requests: write`:

```bash
gh api --method PUT repos/OWNER/REPO/pulls/<n>/artifacts/<name> -F body=@report.md \
  -F commit_oid="$(git rev-parse HEAD)"
```

`body` holds the Markdown, with optional `type` (`generic` or `embedded_html`). Only the `PUT` accepts a name.

## Reading back

Check what evidence already exists before producing more:

```bash
gh pr-artifact list <pr>                 # versions for the PR head commit
gh pr-artifact list <pr> --commit all    # every artifact, whatever its commit
gh pr-artifact view <pr> <number>        # one artifact's content and history
gh pr-artifact view <pr> <number> --json body --jq .body
gh pr-artifact delete <pr> <number> --yes
```

Over REST, read by number: `GET repos/OWNER/REPO/pulls/<n>/artifacts` lists them and `GET repos/OWNER/REPO/pulls/<n>/artifacts/<number>` returns one. The name form of that GET is a 404 — only `PUT` is name-addressed.

## What CI publishes

The `test-e2e` job in `.github/workflows/deploy.yml` publishes one artifact per matrix entry, named `Playwright e2e - <os> - <project>`, with a pass/fail summary, the failing tests and their messages, and the failure screenshots. The script behind it is `.github/scripts/publish-playwright-report.mjs`.

- Publishing is best effort and never fails the build: fork pull requests and merge-queue runs get no token for it, and the preview may be off.
- The job's `playwright-report-<os>-<project>` Actions artifact still holds the full HTML report, traces and video, retained for 7 days. The pull request artifact links to the run; the download is for digging into a trace.
- The job needs `pull-requests: write` for the artifact and `contents: write` for the attached images. Both stay on that job rather than the workflow, since every other job runs with `contents: read`.

## Why the HTML report is not the artifact

`--attach` is refused for HTML artifacts, and the `embedded_html` preview runs under `default-src 'none'` with no workers, no frames and no network. So an HTML artifact can hold text and markup only: inline images do not render, and nothing can be fetched at runtime.

Playwright's `html` reporter is a folder — `index.html` plus its viewer bundle and the `data/*.zip` it fetches, with the trace viewer wanting workers and wasm — which is exactly what that frame forbids. Publish the Markdown summary as the artifact and keep the report folder as the job artifact. A real report UI on the pull request needs the folder hosted somewhere that serves files.
