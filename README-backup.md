# Community Share Register — backup, recovery and operating notes

Install only main.js, manifest.json and styles.css in the existing plugin folder.
Restart Obsidian. The database-cylinder ribbon icon opens Data management.

## Organisation setup
Open Share Register settings, then Organisation → Edit details. A title override takes precedence over the organisation name; if both are blank the title is Community Share Register. Details are stored in Organisation/Organisation.md, not in plugin settings. The title is also shown in Redacted view.
Add, open and replace supporting documents from the Organisation section. Supported selections include PDF, Markdown, text, DOCX/XLSX, ODT/ODS and common images. Replacing keeps the existing filename and requires the same file type. Only open trusted documents. PDFs, Markdown and images open in Obsidian; other supported formats open in the system application. The backup includes Organisation/Organisation.md and all regular files under Organisation/Documents (original binary contents).

## Register of officers
Use Officers in the main navigation to add a person and their first role. The list shows one row per person, with current roles and a current/former officer filter. Select a person to open their detail page. The add-officer form places contact details on the left and the first role on the right; narrow windows stack the panels. An officer can be linked to an existing member or recorded independently. For linked members, contact details may follow the member record or be entered separately; if a representative is recorded, separate officer contact details are required.

Add another role from the officer detail page. Choose Committee member, Chair, Vice-chair, Secretary, Treasurer or Other (enter a custom role). Each role has its own start date, optional end date, and optional appointment and end references. Current roles have no end date. Existing historic roles remain editable; multiple different roles may overlap. The same role cannot have overlapping appointments for the same person. Dates are stored as ISO dates and shown in UK format. Ended appointments are retained. Role history is independent of share holdings and membership status.

The normal member and officer editors use one email and telephone contact, without separate electronic notice controls. Any notice information explicitly recorded in earlier builds is retained in Markdown, backups and CSV exports. The supervised inspection view continues to respect its existing disclosure policy for previously designated notice details; ordinary contact email and telephone remain protected. New notice-specific details are not collected by this simplified interface, so if a society needs to record a separate formal-notice designation it will need to maintain that information separately or review this workflow before relying on the register for statutory inspection.

Officer files are stored under Officers/ as Markdown with structured frontmatter. Existing appointment IDs and dates are unchanged. The Officers page flags unreadable records, missing contact details and broken/duplicate links separately from capital reconciliation. Officer records are included in backups and can be exported as a separate CSV. The backup format remains version 3. Redacted view is a supervised UI safeguard, not a security boundary. The plugin does not confer authority or determine whether an appointment is legally valid.

## Creating and restoring
- Choose Create backup. Encryption is enabled by default. Use a strong unique password (at least 12 characters) and store it separately from the backup; there is no password reset.
- Choose a destination outside the vault. Existing backup files are never overwritten.
- A plain ZIP can be opened with ordinary archive tools. An encrypted .csrbackup file can be opened in the plugin or by the accompanying standalone utility.
- Restore backup inspects the archive, validates file checksums and computes three-way reconciliation from the archived records before offering Restore register. An unreconciled backup can be restored intentionally.
- Restoration requires saving a verified pre-restore recovery copy. It uses the same encryption choice and password as the selected backup. It replaces Markdown records managed under Shareholders, Share Tranches, Transactions and Officers, plus Organisation/Organisation.md and Organisation/Documents. Other vault contents are untouched. Older v0.4.0 backups (manifest v1) restore register records without modifying existing organisation details or documents. Backups with manifests v1 or v2 also retain existing officer files; review member links after restoring an older backup. The selected register settings are restored, except that ID counters retain the highest known values. No application code, Obsidian layout, prior exports, or credentials are backed up.
- A failed write attempts rollback. The recovery copy remains available even after an interrupted restore. This is not an OS-level atomic multi-file transaction. Close other editors and pause synchronisation while creating or restoring a backup. Test on a duplicate/demo vault first.
- Current limits: 128 MiB uncompressed, 20,000 ZIP entries including manifest; these limits include all organisation documents. Keep large unrelated files outside the Organisation/Documents folder. The restore parser accepts the precise archive subset produced by this plugin, not arbitrary repacked ZIPs.
- Imported CSV data and online backup/sync are not implemented in this release.

## Independent recovery (without Obsidian)

An ordinary ZIP contains the original Markdown files, organisation documents and backup-manifest.json (relative file paths, SHA-256 digests, timestamps, counts, selected settings). Extract into a new empty folder. Do not overwrite an existing live register manually. Preserve a copy of the original archive.

For an encrypted backup, retain recover-backup.cjs, which uses only Node.js built-in modules (Node 18+). In Terminal, from the folder containing the utility, use Bash to prompt without echoing the password and pipe it to the recovery utility. Replace input and output filenames with your paths:

```bash
bash -c 'read -rsp "Backup password: " pw; printf "\n" >&2; printf "%s" "$pw" | node recover-backup.cjs "$1" "$2"; unset pw' _ "input.csrbackup" "recovered.zip"
```

The output must not already exist. It is a plaintext verified ZIP; protect the output and extracted files.

### Documented format (v1, v2 and v3)
Plain archive: standard ZIP with UTF-8 names, deflate compression, CRC-32, no ZIP64, no extra fields.
Manifest: JSON with format community-share-register-backup, version 3 (versions 1 and 2 are still supported), created_at (ISO), plugin_version, summary, settings, and files (path, bytes, sha256). Version 1: filenames are restricted to the three register folders. Version 2 additionally supports Organisation/Organisation.md and Organisation/Documents/... files. Version 3 adds Officers/... Markdown records. Document entries are stored as original bytes in the ZIP, not Base64. Plain checksums detect corruption, not malicious rewriting.

Encrypted envelope: 8 ASCII bytes CSRBACK1, 16 random salt bytes, 12 random nonce bytes, 16-byte GCM authentication tag, then ciphertext of the entire ZIP. Derive 32 key bytes using scrypt (N=32768,r=8,p=3) on UTF-8 password bytes and salt. AES-256-GCM uses the 12-byte nonce; AAD is the first 36 bytes. Authenticate the ciphertext and header before trusting plaintext; then validate the manifest and files. No password or key is stored. The encrypted format is custom but documented and independently recoverable with the supplied utility. It is not an encrypted ZIP standard. The backup feature has not undergone an independent security audit.

## Member notes and vault switching
Use Add note in the member reading view. Notes are dated automatically, shown newest first, and can be edited or removed from their three-dot menu. Original creation dates are retained on edits. Notes are plain text stored in the member Markdown frontmatter alongside the other record fields, included in backup/restore, and omitted from CSV and Redacted view. Existing handwritten Markdown content remains unchanged; it is not converted into dated entries. Closed records also support notes.
Switch vault (the separated arrows icon at the bottom of the dedicated ribbon) opens Obsidian’s compact Vault profile menu (with Manage vaults as a separate option). It is unavailable in Redacted view.
