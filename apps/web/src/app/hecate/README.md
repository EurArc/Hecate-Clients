# Own EurArc Hecate pages

Everything in this folder was written for EurArc Hecate, on top of the GPL models and services in
`libs/`. Nothing here was copied or ported from Bitwarden's `bitwarden_license` directories, and
nothing from there may be added. Licence: GPL-3.0, like the rest of this repository.

| Folder                | Page                                        | Route below `/organizations/:id`         |
| --------------------- | ------------------------------------------- | ---------------------------------------- |
| `claimed-domains`     | Claim and verify domains                    | `settings/domain-verification`           |
| `sso`                 | Single sign-on (OIDC, SAML 2.0)             | `settings/sso`                           |
| `device-approvals`    | Approve devices (trusted device encryption) | `settings/device-approvals`              |
| `scim`                | User provisioning                           | `settings/scim`                          |
| `organization-backup` | Encrypted backups and restoring             | `settings/backup`                        |
| `two-person-rule`     | Consent of a second owner for risky steps   | `settings/approvals`                     |
| `policies`            | Enterprise policies                         | `settings/policies`                      |
| `member-access`       | Member access report                        | `reporting/reports/member-access-report` |
| `access-intelligence` | At-risk applications and members            | `access-intelligence`                    |
| `event-integrations`  | Send event logs to a SIEM or a webhook      | `integrations`                           |
| `privileged-controls` | Access rules, audit, rotation, connectors   | `pam`                                    |

Pages outside an organization's settings:

| Folder                | Page                                                  | Route                    |
| --------------------- | ----------------------------------------------------- | ------------------------ |
| `organizations`       | Create an organization, without plans or licence file | `/create-organization`   |
| `privileged-controls` | Own and pending access requests                       | `/pam`                   |
| `secrets-manager`     | Secrets, projects, machine accounts, access tokens    | `/sm/:organizationId`    |
| `providers`           | Look after several organizations                      | `/providers/:providerId` |

The dialogs for timed access in the web vault, the browser extension and the desktop app are in
`libs/pam`. The server side of Privileged Controls is described in chapter 17 of the Hecate
interface specification; it is not compatible with Bitwarden's.
