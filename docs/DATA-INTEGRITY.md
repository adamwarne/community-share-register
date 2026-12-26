# Data integrity, privacy and limitations

## Data ownership and files
| Folder | Contents |
| --- | --- |
| Shareholders | One Markdown member file; structured identity, contact, status, holdings, nominee, notes and activity. |
| Share Tranches | One Markdown tranche file; issue terms and projected totals. |
| Transactions | Segmented Markdown journals with JSON Lines events; replay drives holdings and tranche totals. |
| Officers | One Markdown officer file per person; appointment history and member link or separate contact details. |
| Organisation | Organisation.md and documents selected by the user. |

The journal is authoritative for capital and holding projections. Monetary quantities are stored as integer pence and share quantities as integers. Existing legacy IDs continue to resolve; new sequential references are reserved before use. Gaps are intentional; references are never deliberately recycled. Backups retain managed records and selected settings, not the complete vault or app installation. See the documented independent recovery format in README-backup.md.

## Integrity review
- Membership status is distinct from financial reconciliation. Normal incoming movements require an active member. Combined activation or explicitly approved nominee transfer records the financial journal and projection before activating the recipient; writes across files are not atomic. If activation fails after a journal commit, pending holdings are flagged and must be reviewed rather than re-entered. Existing pending holdings remain in financial totals.
- Historical capital corrections are append-only events with previous and corrected opening quantities and evidence. They adjust the opening basis, not subsequent business transactions or member holdings. Older versions cannot replay this new event type; use 0.5.5 or later for corrected registers and backups.
- Journal replay checks event sequencing, identifiers, quantities, balances and link integrity. Three-way reconciliation compares the journal, holdings and tranche totals.
- Appended journal segments use the vault's process method with a stale-content check. Member frontmatter changes use Obsidian's frontmatter API. A plugin-local lock serialises transaction and restore operations within one instance.
- Multi-file changes are not atomic. If journal recording succeeds but a member projection fails, stop processing, examine Reconciliation and use Repair register if offered after reviewing the authoritative journal; a verified recovery backup is required. A multi-tranche nominee transfer can partially complete; inspect the journal before retrying. Restore creates a verified pre-restore recovery copy and attempts rollback on error.
- Repair register appears in Reconciliation only when validated journals disagree with saved holdings or tranche totals and no other integrity issues exist. It does not change journal history or force capital allocation to balance. If interrupted, review Reconciliation before retrying or restore the recovery copy.
- Clear register requires typing CLEAR, a preview of record file counts and a verified recovery backup outside the vault. Only recognised member, tranche, journal and officer Markdown records are removed. Unrecognised files in reserved folders block clearance; move unrelated files elsewhere or resolve damaged headers first. Organisation records/documents, settings, sequential ID counters and unrelated files remain. A failed clear attempts to restore removed records; if that fails, use the recovery copy. This is not secure filesystem erasure or a retention procedure.
- Backup validation checks paths, manifest, CRC and SHA-256, size bounds, duplicate/conflicting paths and encrypted authentication. These checks are not a third-party security audit. Plain ZIP digests detect accidental corruption, not malicious editing. Neither journals nor the live Markdown are tamper-proof.
- Single writer only. Do not concurrently edit a vault from multiple machines, sync engines, other plugins or external editors. Pause synchronisation during backup, restore and transaction work. No distributed locking or conflict resolution is supplied.
- The plugin reserves the named folders above. Use a dedicated vault, not a vault with unrelated files in those folders.

## Privacy
The register stays on the local filesystem unless the user uses external sync, backup, or export. No account, advertising or usage analytics is implemented. The optional update checker requests only public GitHub release metadata; no register data is sent. Automatic checks can be turned off in Software updates. Selected organisation documents may be opened in another application; only open trusted documents. CSV exports are plaintext and include personal data. Temporary inspection PIN is not an authentication boundary and is not persisted. Protected file controls are reversible UI guardrails; a user with filesystem access can still inspect or modify records. Secure the computer, vault and backup destinations using appropriate device encryption and access controls.

## Filesystem access boundary

- Register reads and writes use Obsidian's vault APIs. Markdown enumeration identifies files within the reserved folders; unrelated file contents are not read, except the explicitly offered default Welcome.md cleanup. Initial onboarding checks whether the vault is populated without reading unrelated notes.
- Node filesystem access supports explicit desktop Save As for CSV and backups, and user-selected backup inspection/restore. It checks the destination directory and archive paths, does not silently overwrite backups, and rejects linked CSV overwrite targets. The most recent export directory is remembered locally. No background filesystem crawl or network transfer of register records is implemented. Software update detection does not depend on access to register files.
- The independent command-line recovery utility is separate from the installed plugin. Desktop filesystem permissions still apply; redaction and file protection are UI guardrails, not a sandbox.

CSS uses plugin-prefixed classes and opt-in dedicated workspace selectors. Remaining scoped host overrides and relational selectors support the native Obsidian layout, protected-file display and redacted inspection; changing them wholesale risks regressions across themes.

## Rulebook and statutory scope
The product is intended to assist volunteer committees, not certify compliance. Compare it against the society's own registered rules and the applicable requirements. In particular, [section 30 of the Co-operative and Community Benefit Societies Act 2014](https://www.legislation.gov.uk/ukpga/2014/14/section/30) identifies register particulars, including where notified a formal electronic notice address and its purposes, and other property interests. The simplified UI does not collect new separate electronic-notice designations; legacy values are retained. Other property beyond supported share/loan-conversion workflows is not a complete register of all loans or deposits. Maintain any additional required particulars under an appropriate supplementary process until those workflows are available. Check that privacy and inspection methods meet the society's obligations. Retention review is not automatic deletion.

## Review status
Internal source review and simulated regression tests on this candidate; no independent penetration test, formal audit, real multi-user or desktop compatibility certification. Local Electron and native menu internals may change between Obsidian releases or themes. Direct native Settings and command-palette alternatives remain available where shortcuts fail. Desktop-only flag is deliberate; the mobile platform is not supported.
