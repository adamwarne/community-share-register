# Changelog

## 0.6.10 — first-member activation guidance and workspace polish

- In a clean register without a share tranche, guide pending-member activation to the Add share tranche form instead of reporting a data integrity exception; real integrity exceptions still block activation.
- Simplify the activation wording to “Allocate issued shares”. Allocation and new issuance rules are unchanged.
- Reserve title-bar space above the dedicated toolbar so its first button cannot overlap the macOS window controls. Hide the native header actions on rendered register records in Dedicated workspace, including the Reading/Edit toggle; ordinary notes and normal workspace retain their native controls.

## 0.6.9 — dedicated toolbar and software updates

- Provide a dedicated six-icon toolbar independently of the host ribbon preference, including clean installations where Obsidian hides its native ribbon. Normal mode and the host preference are unchanged.
- Show a discreet update notification with installed and available versions, release history and a shortcut to Obsidian’s native update settings. Optional daily public GitHub release checks are enabled by default, work independently of register data and can be disabled; the plugin never installs updates itself.

## 0.6.8 — first-run Welcome detection

- Recognise the new-vault Welcome wording reported in Obsidian 1.16.2 (including “When you are ready” and the internal Importer plugin link) so the register automatically opens in the intended focused workspace. Preserve customised notes, attachments and existing workspace preferences.

## 0.6.7 — managed record navigation

- Hide the duplicate native file-path breadcrumbs and history arrows on rendered member, tranche and journal records in Dedicated workspace. Keep the register breadcrumbs, tabs, ordinary notes and normal workspace unchanged.

## 0.6.6 — register navigation polish

- Hide the native history arrows in the dedicated Share Register view, without affecting ordinary Obsidian views or the normal workspace.

## 0.6.5 — member creation fix

- Open the Add member form with empty contact fields when the member list passes a null record; preserve existing values during edits. Test the same invocation used by the member list, including saving and refreshing the view.

## 0.6.4 — simpler tranche creation

- Label the opening quantity Shares issued and initialise cancelled shares to zero. Existing records, cancellation transactions and evidenced opening-capital corrections are unchanged.

## 0.6.3 — first-run experience

- Open a focused register workspace automatically in an empty or stock Welcome-only vault; collapse both sidebars and close default Welcome and Graph tabs without deleting notes or disabling core features.
- Preserve populated vault layouts and existing plugin preferences.
- Show a neutral Not yet configured reconciliation state before the first valid tranche; genuine integrity and capital exceptions remain visible.

## 0.6.2 — reproducible build layout

- Separate readable plugin source from generated root installation file.
- Build from an empty output directory without external dependencies or subprocesses; package the same bytes for GitHub attestations.
- No changes to register functionality or data format.

## 0.6.1 — community review remediation

- Reproducible dependency-free build, lockfile and GitHub build provenance.
- Release assets limited to the three Obsidian plugin files.
- CSV overwrite checks reject symbolic links, hard links and changed destinations.
- Simplified dedicated ribbon selectors and removed unnecessary column-gap syntax; retained scoped host overrides for compatibility.
- Documented the local filesystem access boundary.

## 0.6.0 — initial public release candidate

- Prepare the initial public release under the MIT licence, with author and copyright attribution.
- Retain all functionality from 0.5.10; no change to the register schema, financial logic or workflows.
- Document local file access, privacy boundaries, known limitations and private security-reporting arrangements.

## 0.5.10 — dedicated workspace sidebars

- Hide both native sidebar toggle buttons and keep both sidebars collapsed while Dedicated workspace is enabled. The register ribbon and normal settings remain accessible. Disabling dedicated mode or unloading the plugin restores native sidebar controls. Fresh installs remain opt-in.

## 0.5.9 — simplified recovery and clear register

- Replace per-tranche rebuild controls with a single context-sensitive Repair register action for verified journal/projection mismatches only. Require a verified recovery backup first; journal history remains unchanged.
- Centralise demonstration data and maintenance in Data management. Clear register previews record counts, requires an explicit CLEAR confirmation and verified recovery backup outside the vault, removes recognised register Markdown records only and attempts rollback on failure. Organisation documents, settings, ID counters and unrelated files are retained.

## 0.5.8 — transaction form alignment

- Keep quantity and effective date controls aligned using short labels and aligned input rows.
- Show available shares and earliest-lot guidance in the live transaction preview, updated for the selected member and tranche. Retain signed adjustment guidance. No changes to transaction rules or stored data.

## 0.5.7 — membership eligibility controls

- Only active members can receive normal allocations, new issues or ordinary transfers. Pending applicants cannot dispose of holdings; evidence-backed reducing corrections remain available on non-active records.
- Activate approved applications with an initial allocation from previously issued capital or a new issuance, or activate without duplicating existing registered holdings.
- Require explicit recipient membership approval when transferring to a new or pending nominee; activate after the first successfully recorded and projected transfer.
- Current members count and scope include active members only; pending applications have their own filter and count. Flag pending records with holdings separately from financial reconciliation.
- Preserve existing records and journals; no migration or automatic activation.

## 0.5.6 — tranche display fixes

- Show the individual tranche three-way reconciliation status independently of other tranches’ allocation differences; retain the overall status indicator and warnings for data-integrity exceptions. Refresh the tranche after historical capital correction.
- Shorten the nominal capital label and wrap whole summary tiles rather than splitting their labels.

## 0.5.5 — historical tranche capital correction

- Correct previously recorded opening issued and cancelled shares with mandatory supporting evidence and live capital/reconciliation preview.
- Append a distinct journal event carrying old/new quantities; retain subsequent issuance, cancellation, allocation and transfer history without changing member holdings.
- Display and export corrections in transaction history. Older plugins cannot replay the new event type; back up before upgrading and use 0.5.5 or later after a correction.

## 0.5.4 — tranche fixes

- Correct misplaced membership lifecycle controls in the tranche detail renderer; restore those controls to member details.
- Assign immutable tranche IDs at save (ISSUE-YYYY-NN, based on issue year; next available sequence). Existing IDs are retained. High-water marks survive backup and restore.
- New end-to-end simulated rendering and creation regression tests.

## 0.5.3 — publication readiness candidate

- New installations leave the dedicated workspace and managed-file protection off until explicitly enabled; existing stored preferences retained.
- First-run notice explains navigation; an empty vault opens the Register without collapsing sidebars. Welcome.md is never removed automatically. The optional setting moves only an unchanged stock Welcome.md in an otherwise empty Markdown vault to Trash.
- Clear pending member/journal render timers on unload; replace repeated reading-mode console diagnostics with a one-time notice.
- Use native setting section headings and set desktop minimum to 1.15.1 (known tested baseline for earlier build).
- Generic demonstration names for new demo data, with no changes to existing records.
- Introduce repository documentation, reproducible Node regression runner and draft cross-platform CI.
- Backup format, journal schema and existing register records remain compatible; no new financial workflows.

## 0.5.2

Simplified officer entry and detail, contact/role layout and removal of intrusive new formal-notice controls. Existing notice fields remain readable and preserved.

## Earlier development

Local prototypes introduced member and tranche management, reconciliation, transactions, nominee and disposal workflows, Redacted view, local backup and restoration, organisation settings and member notes. Historical builds are not public releases.
