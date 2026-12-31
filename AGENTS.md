# Keeping the screenshots current

Review README.md and GUIDE.md with every change. Keep the README short. When the interface changes, refresh affected screenshots in the same commit. Add coverage for important new views and remove obsolete captures, links and entries in scripts/screenshots.cjs. Use simulated hardware and test signals only.

With Node.js and Chrome installed, run these commands from the repository root.

```sh
npm install --no-save --package-lock=false playwright@1.62.1
node scripts/screenshots.cjs
```

Inspect the images for clipping, stale labels and private information. Stage the updated PNGs and scripts/screenshots.sha256 with the UI changes. Run `node scripts/screenshots.cjs --check` to verify the staged web files and captures. Enable the same check on commit in a fresh clone with `git config core.hooksPath .githooks`.

Keep builds, archives and local settings out of Git.
