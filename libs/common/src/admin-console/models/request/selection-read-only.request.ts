export class SelectionReadOnlyRequest {
  id: string;
  readOnly: boolean;
  hidePasswords: boolean;
  manage: boolean;
  /** When the right ends by itself. `null`: it has no end. `undefined`: the end stays as it is. */
  expirationDate?: string | null;

  constructor(
    id: string,
    readOnly: boolean,
    hidePasswords: boolean,
    manage: boolean,
    expirationDate?: string | null,
  ) {
    this.id = id;
    this.readOnly = readOnly;
    this.hidePasswords = hidePasswords;
    this.manage = manage;
    this.expirationDate = expirationDate;
  }
}
