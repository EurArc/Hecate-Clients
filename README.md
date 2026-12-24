<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/images/hecate-logo-white.svg" />
    <img src="docs/images/hecate-logo-petrol.svg" alt="Hecate" width="320" />
  </picture>
</p>

<p align="center">
  <strong>The password manager client apps of EurArc.</strong><br />
  For organizations and private persons, on your own server.
</p>

---

# Hecate Client Applications

This repository houses the Hecate web vault, browser extension, desktop app and command line. They
talk to a server that you choose. There is no preset server, no telemetry and no paid tier in the
apps.

> [!NOTE]
> Hecate is under active development. There are no signed builds or store releases yet.

| App               | Folder                         | Runs on                                       |
| ----------------- | ------------------------------ | --------------------------------------------- |
| Web vault         | [`apps/web`](apps/web)         | Current browsers, served by the Hecate server |
| Browser extension | [`apps/browser`](apps/browser) | Chrome, Edge, Opera, Firefox, Safari          |
| Desktop           | [`apps/desktop`](apps/desktop) | Windows, macOS, Linux                         |
| Command line      | [`apps/cli`](apps/cli)         | Windows, macOS, Linux                         |

## Features

**Vault**

- Logins, passkeys, cards, identities, notes and SSH keys, encrypted on your device
- Autofill, inline menu, one-time codes, generators for passwords, passphrases and usernames
- Encrypted sharing with Send, file attachments, import from other password managers
- Password health and check for leaked passwords

**Several accounts at once** (browser extension and desktop app)

- One list with the items of all unlocked accounts by default, with search and filters by vault, type
  and folder
- Duplicate or move items, also into another vault or account, including their attachments
- Copy from any unlocked account without switching to it; the extension also fills from it
- Find duplicate logins across accounts
- Unlock accounts that share a master password together. Every account opts in on its own

**Organizations**

- Shared folders, groups, roles, policies and event logs
- Owners can forbid members to duplicate or move items out of the organization
- Single sign-on (OIDC, SAML 2.0), trusted devices, user provisioning (SCIM), claimed domains
- Secrets Manager for machine accounts and provider portal for several organizations
- Privileged Controls: approval and timed access for sensitive items, rotation and audit
- Reports on member access and at-risk applications, event forwarding to a SIEM or webhook

The features for organizations need a Hecate server that supports them.

## Get started

You need [Node.js](https://nodejs.org) 24.17 or newer with npm 11, and
[Rust](https://rustup.rs) for the desktop app.

```bash
git clone https://github.com/EurArc/Hecate-Clients.git
cd Hecate-Clients
npm ci
```

| App                            | Run in the app's folder                                     | Result      |
| ------------------------------ | ----------------------------------------------------------- | ----------- |
| Web vault                      | `npm run dist:oss:selfhost`                                 | `build/`    |
| Extension for Chrome, Edge     | `npm run build:prod:chrome`                                 | `build/`    |
| Extension for Firefox          | `npm run build:prod:firefox`                                | `build/`    |
| Desktop                        | `npm run build-native`, `npm run build`, `npm run pack:dir` | `dist/`     |
| Command line for your platform | `npm run dist:oss:win`, `dist:oss:mac` or `dist:oss:lin`    | `dist/oss/` |

To try the extension, open `chrome://extensions`, turn on developer mode and load
`apps/browser/build`. The production builds of the web vault and the extension need about 8 GB of
memory.

Before you commit, run `npm run lint`, `npm run test:types` and `npm test`.

## Repository layout

| Path       | Content                                                                                           |
| ---------- | ------------------------------------------------------------------------------------------------- |
| `apps/`    | The four apps. Hecate's own web pages are in [`apps/web/src/app/hecate`](apps/web/src/app/hecate) |
| `libs/`    | Shared code: UI components, vault, sign-in, key management, importers                             |
| `libs/pam` | Dialogs and services for Privileged Controls                                                      |
| `e2e/`     | End-to-end tests                                                                                  |
| `docs/`    | Developer notes                                                                                   |

Design rules, colors and logos come from the
[EurArc guidelines](https://github.com/EurArc/Guidelines-and-General-Information).

## Contribute

Issues and pull requests against `main` are welcome. Read [CONTRIBUTING.md](CONTRIBUTING.md) first.
Please report security problems privately, as described in [SECURITY.md](SECURITY.md).

## License

Hecate is free software under the [GNU General Public License v3.0](LICENSE_GPL.txt). Origin,
changes and third-party parts are listed in [NOTICE](NOTICE).

## Based on Bitwarden

Hecate is a modified version of the [Bitwarden client applications](https://github.com/bitwarden/clients)
by Bitwarden Inc. It contains only their GPL-licensed code. EurArc is not affiliated with or endorsed
by Bitwarden Inc., and "Bitwarden" is their trademark.
