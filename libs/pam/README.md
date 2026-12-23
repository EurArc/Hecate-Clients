# pam

Privileged Controls of EurArc Hecate: items that open only for a limited time.

Written for Hecate from its own interface description (chapter 17 of the specification). It contains
no code from Bitwarden's commercial modules.

- `ProtectedItemService` implements the app-wide `RevealedCipherService`. It loads the full item
  while access is running and keeps it in memory only.
- `AccessPanelComponent` is the panel in the item view (`CIPHER_VIEW_BANNER`) of the web app, the
  browser extension and the desktop app.
- `AccessRequestService` and `AccessFormDialogComponent` are also used by the pages in
  `apps/web/src/app/hecate/privileged-controls`.
