# Release process — community review

## Local checks
1. Review the exact candidate source, run npm ci, npm run build, npm run check and npm test. Confirm root main.js and dist/main.js match src/main.js byte-for-byte.
2. Use a copy of an existing vault and a fresh vault on macOS; also test Windows and Linux desktop before asserting support. Use the checklist below.
3. Author and copyright holder Adam Warne and MIT licence confirmed; root LICENSE included. The proposed plugin ID was not found in the published community-plugins.json index on 25-Dec-2026; final uniqueness validation occurs at submission. Enable GitHub private vulnerability reporting before opening the repository to users. No personal/production data in repository.
4. Create a public GitHub repository named community-share-register (proposed), commit source, docs, approved licence and manifest to its default branch. Check CI. Do not upload entire workspace, vault, test output with personal data or historical experimental archives.
5. Run the Release workflow on the default branch after green CI. It validates the manifest version, runs tests, builds the three plugin assets, attests their provenance, and creates the matching GitHub release. The independent recovery utility remains in the repository rather than the release assets.
6. Sign in at https://community.obsidian.md, link GitHub, submit the repository, address automated review feedback, then approve listing/publication. New fixes require a new version and matching release. Do not publish until the maintainer agrees.

Official instructions: https://docs.obsidian.md/plugins/releasing/submit-plugin ; https://docs.obsidian.md/community-directory/submission-requirements-for-plugins .

## Manual desktop acceptance checklist
- Existing v0.5.2 vault: back up before replacing the three plugin files. Restart; personal settings, organisation, officer roles, members, holdings, notes, nominations, history and reconciliation unchanged.
- New empty vault: no automatic note deletion or native ribbon alterations. Open Register from command palette. Test with ribbon hidden and shown. Enable the two workspace options; verify both sidebars collapse and their toggle buttons disappear, including after layout restoration and native shortcut attempts. Verify the ribbon, navigation, native appearance/settings, quick switch vault, and return to normal sidebar controls after disabling the mode. Verify unload/re-enable and that unrelated notes/vaults aren't affected.
- Generate demo data in disposable vault. Confirm three members, three tranches, 200 shares, £2,750 nominal capital. Allocate, transfer, close and dispose, edit notes/nominees and add/end overlapping officer roles; verify the journal and reconciliation after every step. Correct opening historical capital in a test tranche; verify that original events, later movements and individual holdings are unchanged. Confirm a corrected backup can be inspected. Add a pending applicant, verify normal allocation and receipt of transfers are blocked, activate with first shares, and check pending filters and membership exceptions. Test an approved new nominee transfer.
- Redacted view in a supervised single window: no private holdings, notes, nominees, financial totals, ordinary email or telephone; names and postal addresses visible. Check search, keyboard, attempted exit, withdrawal of PIN, and export disabled while active. Confirm no private content in inspection dialog; use only supervised mode.
- Export member, officer and transaction CSV files via native dialogs; cancel/overwrite/reveal behaviour. Test full and filtered views. Inspect CSVs with a text editor.
- Create encrypted and plain backups outside the vault, restore into new disposable vault, test wrong password and cancellation; compare member/tranche/officer totals, attachments, and journal. Test independent recovery utility.
- Test default and a chosen theme, light/dark, narrow/wide windows, standard display scaling, tab navigation and keyboard access. Test optional cleanup only with untouched default Welcome.md; customised welcome note remains.
- Confirm fresh install, unload and upgrades on current stable Obsidian desktop. Confirm limitations and readme match actual behaviour. Verify no personal data or credentials in release assets.

- In a disposable vault, simulate a valid journal with stale member holdings/tranche totals; check that Repair register appears only for repairable mismatches, requires a recovery backup and preserves journal bytes. Confirm missing/invalid journals and ordinary allocation gaps do not expose Repair register. Clear register: verify counts, wrong confirmation, backup cancellation, successful reset, organisation/attachment/unrelated-file preservation and demo generation again. Restore the saved pre-clear backup.

## Staging and user acceptance

Push candidate changes to the `staging` branch. The Test workflow runs the cross-platform regression suite and uploads the three installable plugin assets as `community-share-register-uat` after the Linux tests pass. Download from the run's Artifacts section (sign into GitHub), extract, and copy only main.js, manifest.json and styles.css into a dedicated test vault's plugin folder. Restart Obsidian or disable/re-enable the plugin. Preserve data.json and all vault records. For first-run testing, use a new disposable vault with no previous plugin settings. Do not sync or commit live register data.

After acceptance and successful CI, promote the accepted commit to main and run the Release workflow. No production release is created by staging pushes.
