# Contributing

Thank you for helping with Hecate.

1. Open an issue before you start on something larger.
2. Branch from `main` and keep a pull request to one topic.
3. Add or update tests, then run `npm run lint`, `npm run test:types` and `npm test`.
4. Write code, comments and texts in English.

## Rules

- **License:** Contributions are licensed under GPL-3.0. Never add code from Bitwarden's
  `bitwarden_license` directories or the package `@bitwarden/commercial-sdk-internal`, and do not
  port it. The lint rules check the imports.
- **Security:** Never send or log decrypted vault data, keys or passwords. Encryption belongs in the
  SDK, not in this repository.
- **Design:** Use the components in `libs/components` and follow the
  [EurArc guidelines](https://github.com/EurArc/Guidelines-and-General-Information).
- **Names:** The import scope `@bitwarden/*` and the protocol names stay as they are, so that changes
  from upstream can still be merged.
