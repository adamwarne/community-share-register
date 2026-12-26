# Community Share Register

Manage a community society's share register in a local Obsidian vault. Designed for volunteer committees that want to retain control of their records rather than depend on a hosted register service.

**Website:** [share-register.cottinghamshop.co.uk](https://share-register.cottinghamshop.co.uk/) — getting started, help and feedback.

**Early public release. Desktop only.** Use a separate vault, backed up regularly. Test with fictional data before relying on it for live records.

## What it does

- Member details, membership lifecycle, nominees, closure and disposal follow-up, and dated notes.
- Multiple share tranches, allocations, completed transfers, withdrawals, donations, corrections and journal-derived history.
- Three-way reconciliation of member holdings, tranche totals and transaction journals.
- Officers with independently dated, potentially overlapping appointments.
- Supervised Redacted view for inspection, CSV exports, local backup and restore, and organisation details and documents.
- Readable Markdown and structured frontmatter; no account, network service, telemetry or subscription required.

## Installation and first use

1. Install Obsidian desktop 1.15.1 or later. Create a new, separate vault for the register.
2. Install Community Share Register from Obsidian’s Community plugins browser. For manual installation, copy **main.js**, **manifest.json** and **styles.css** into `.obsidian/plugins/community-share-register/` inside that vault. Enable Community plugins and then Community Share Register. Restart if necessary.
3. Open the command palette and select **Open Share Register**. The dedicated workspace has its own six-icon toolbar, independent of the native ribbon preference. In ordinary mode, use Obsidian Settings → Interface → Show ribbon if needed.
4. Open **Share Register settings**. Enter the organisation name and optionally upload supporting documents. In Workspace, enable **Dedicated workspace** and **Protect managed files** if you want the simplified, register-focused experience. Dedicated workspace is enabled automatically only on first activation in an empty or unchanged Welcome-only vault. Protect managed files remains opt-in on new installations; existing preferences are preserved. The stock Welcome and Graph tabs are closed on first activation in a new empty vault; the note is not deleted and Graph remains available in Obsidian. An unchanged default Welcome.md may be removed explicitly from settings.
5. To explore the workflows, generate fictional demonstration records from Data management in a separate empty test vault. Do not generate demonstration data in your live register.
6. Add your real member and tranche records in your live vault. Reconcile and make a verified backup before switching to live operations.

When an update is available, select the status-bar notification, or use Share Register settings → Software updates. Go to updates opens the native Community plugins settings; use Check for updates and Update there.

See [Getting started](docs/GETTING-STARTED.md) and [Backup and recovery](README-backup.md).

## Local data and privacy

The plugin is free and open source. The plugin reads and writes specific Markdown records and supporting documents inside the vault. It reads selected files for restore and document attachment, writes CSV exports and backups to user-selected filesystem destinations, and can ask the system to reveal an export or open a selected supporting document. It uses local desktop and Electron facilities for these features. Register records and configuration are never sent by the plugin. The optional software update checker (enabled by default) requests public release metadata from the GitHub API at `https://api.github.com/repos/adamwarne/community-share-register/releases/latest`, at most once a day automatically, or when you select Check now. GitHub receives normal connection metadata such as your IP address; no vault, society, member or usage data is included in the request. You can disable automatic checks in Share Register settings → Software updates. All register functions work offline, and the plugin never downloads or installs its own updates. Release-history links open GitHub only when selected.

The live vault and plain CSV files/ZIPs are **not encrypted by this plugin**. Encrypted backup is available; protect passwords and test recovery. Do not share a live vault with inspection visitors. Redacted view is a supervised presentation aid, not a user permissions or data security system. The register remains readable through the filesystem or other applications. There is no multi-user concurrency control, cryptographic journal signature, independent security audit or automatic backup service.

## Scope

This plugin supports record-keeping, not automatic payments, legal approval or eligibility decisions. Compatibility with a society's own rules and applicable legal requirements must be verified before operational reliance. Formal notice designations and non-share property require particular attention. See [Limitations and data integrity](docs/DATA-INTEGRITY.md).

CSV import, AirRegister migration, configurable society rules, interest distributions, attestation campaigns, off-site backup and online register synchronisation are planned separately.

## Feature requests and feedback

See the [planned enhancements and feature requests](https://github.com/adamwarne/community-share-register/issues?q=is%3Aissue+is%3Aopen+label%3Aenhancement). If a feature would help your society, add a 👍 reaction to its issue or share a practical use case in a comment. You can also [suggest a new feature](https://github.com/adamwarne/community-share-register/issues/new/choose) or email [share-register@cottinghamshop.co.uk](mailto:share-register@cottinghamshop.co.uk) if you prefer not to use GitHub. Please do not include members’ personal details. These proposals are not release commitments; community feedback will help inform priorities.

## Development

The readable JavaScript in `src/main.js` is the actual plugin source. No bundler or third-party dependencies are required. `npm ci` followed by `npm run build` generates the root `main.js` and the three identical installation assets in `dist/`. See [Contributing](CONTRIBUTING.md) and [release process](docs/RELEASE.md). Run `npm run check` and `npm test` with Node.js 18 or newer and Python 3 (`python3` on macOS/Linux; `python` on Windows). The tests simulate Obsidian APIs and exercise real local ZIP/crypto/file operations; they do not replace desktop testing.

Licensed under the [MIT License](LICENSE). Copyright © 2026 Adam Warne. An independent community plugin, not affiliated with or endorsed by Obsidian.
