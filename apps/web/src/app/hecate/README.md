# Own EurArc Hecate pages

Everything in this folder was written for EurArc Hecate, on top of the GPL models and services in
`libs/`. Nothing here was copied or ported from Bitwarden's `bitwarden_license` directories, and
nothing from there may be added. Licence: GPL-3.0, like the rest of this repository.

| Folder                | Page                                        | Route below `/organizations/:id`         |
| --------------------- | ------------------------------------------- | ---------------------------------------- |
| `claimed-domains`     | Claim and verify domains                    | `settings/domain-verification`           |
| `sso`                 | Single sign-on (OIDC, SAML 2.0)             | `settings/sso`                           |
| `device-approvals`    | Approve devices (trusted device encryption) | `settings/device-approvals`              |
| `ldap`                | Sign-in with an LDAP directory              | `settings/ldap`                          |
| `scim`                | User provisioning                           | `settings/scim`                          |
| `organization-backup` | Encrypted backups and restoring             | `settings/backup`                        |
| `roles`               | Named roles, choice of a member's role      | `settings/roles`                         |
| `two-person-rule`     | Consent of a second owner for risky steps   | `settings/approvals`                     |
| `policies`            | Enterprise policies                         | `settings/policies`                      |
| `member-access`       | Member access report                        | `reporting/reports/member-access-report` |
| `access-intelligence` | At-risk applications and members            | `access-intelligence`                    |
| `event-integrations`  | Send event logs to a SIEM or a webhook      | `integrations`                           |

Pages outside an organization's settings:

| Folder          | Page                                                  | Route                    |
| --------------- | ----------------------------------------------------- | ------------------------ |
| `organizations` | Create an organization, without plans or licence file | `/create-organization`   |
| `providers`     | Look after several organizations                      | `/providers/:providerId` |
