# Getting started

## Set up once
Create a separate vault and enable the plugin as described in the README. Dedicated workspace supplies its own toolbar independent of the native ribbon. Use the command palette if the toolbar is unavailable. On first activation in an empty or unchanged Welcome-only vault, the register opens automatically with Dedicated workspace enabled, both native sidebars collapsed and the stock Welcome and Graph tabs closed. No note is removed or core feature disabled. Existing populated vaults retain their workspace; opt into Dedicated workspace in settings if desired. Protect managed files remains optional. An empty register shows Not yet configured until a tranche is recorded. Dedicated workspace keeps both native sidebars collapsed and hides their toggle buttons. To access raw vault files again, switch Dedicated workspace off using the register settings ribbon icon or command palette; normal Obsidian controls return. Both settings can be switched off. The simplified ribbon is not a security control.

Set your organisation title and supporting documents. Review the evidence requirements and archive review period (six years is an initial software default, not a prescribed legal retention period). Set it according to your society's policy. Archive review dates do not trigger automatic deletion.

## Software updates
The status bar shows Update available only when a newer stable release is known. Select it to review release history and open Obsidian’s Community plugins settings. Select Check for updates, then Update next to Community Share Register. Automatic metadata checks can be switched off, or run manually, in Share Register settings → Software updates. No register data is sent and the register works offline.

## First practice session
In a disposable empty vault, generate demo data. Three fictional members and three tranches have a total of 200 shares and £2,750 nominal capital. Open a member, review holdings, add a note, add an existing member as a nominee, and try a completed transfer. Check Reconciliation after each change. The quantities and nominal capital should reconcile; a transfer does not change total issued or outstanding capital. Close a test member with outstanding holdings and follow the pending-disposal indicator. The transfer-to-nominee action is associated with recorded death closure; confirm the necessary approvals outside the plugin.

Practice creating an officer who is an existing member, and another who is not. Add an overlapping role to the first officer and end just that role. Review the current and former officers.

## Live register
Do not mix demo and real records. Enter member and tranche details, then record completed events from supporting evidence. New tranches begin with the entered shares issued and zero cancelled shares. Record subsequent cancellations through the applicable transactions; if the original opening capital was misstated or historical cancellations need to be established, use the evidenced capital correction workflow. An activation or transfer record does not confer eligibility or replace the society's approval. Use member search and status filters; totals for filtered results reflect the displayed records. Check the overall register in Reconciliation. The separate disposal indicator shows unresolved closed members even when financial reconciliation is green.

## Inspection
Open Redacted view and set a temporary exit PIN. The view presents names and addresses and masks financial/private fields rather than preserving their original length. It is for supervised inspection only. Do not give a visitor unrestricted access to the device, vault, files, other windows or other applications. Exit with the PIN. The PIN is not a password for the data.

## Back up and export
Data management (database ribbon icon or command palette) creates a compressed backup, encrypted by default. Store the backup separately from the vault; use a strong unique password and keep it safely separate. Verify recovery in an empty test vault. For reporting, Export produces CSV files in a location you choose, with a notification and reveal action where supported. CSV is plaintext and not a complete backup.

See also [backup and recovery](../README-backup.md).

When adding a share tranche, enter a descriptive name and select the issue date. The ID is assigned on save as ISSUE-YYYY-NN, using the next sequence for the selected year. It cannot be edited, even if the date or description is changed later. Existing manually entered IDs remain unchanged.

To amend inaccurate opening capital, open a tranche and choose **Correct historical capital**. Enter corrected historical issued and cancelled quantities and a reason or evidence reference. Review the projected outstanding capital and reconciliation difference before confirming. Subsequent issues and cancellations and all member holdings remain unchanged. It is valid to record a supported historical correction that leaves a reconciliation difference; investigate the remaining difference rather than adjusting capital to force a match. For actual new issuance, use Record issuance instead.

## Membership activation and initial holdings
New applicants appear under Pending applications, not Current members. Once membership is approved, choose Activate membership. Where the applicant has no recorded shares, record the initial holding in one tranche: allocate already-issued unallocated shares, or record an authorised new issuance. Review the society’s minimum share requirement before confirming; the plugin does not hard-code a society-specific minimum. Existing pending holdings remain intact, and activation does not duplicate them. Ordinary allocations, issuances and incoming transfers require active membership. A pending or closed member’s historical holding can only be reduced via a supported correction with evidence (closed members can also use applicable disposal workflows). For a death-related transfer to a new or pending nominee, explicitly confirm membership approval and provide any required reference; no ordinary transfer may bypass membership eligibility.

The amber membership-exception indicator and Reconciliation section flag pending records with holdings independently of financial reconciliation. Do not delete holdings to clear the indicator. Review the evidence and activate an approved member or correct an erroneous allocation. If a journal commits but projection or activation fails, inspect the journal and Reconciliation before proceeding; repair projections where necessary and activate the existing holdings rather than entering another initial holding.

To reset a disposable test register, use Data management → Clear register. Review the counts, type CLEAR, and save the recovery backup. Organisation details and documents, settings, ID counters and unrelated vault files are retained. Generate data becomes available again when the register is empty. In Reconciliation, Repair register appears only for validated journal/projection mismatches; save a recovery backup before proceeding. Capital allocation differences must still be investigated separately.
