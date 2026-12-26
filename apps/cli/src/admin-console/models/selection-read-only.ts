export class SelectionReadOnly {
  static template(): SelectionReadOnly {
    return new SelectionReadOnly("00000000-0000-0000-0000-000000000000", false, false, false, null);
  }

  id: string;
  readOnly: boolean;
  hidePasswords: boolean;
  manage: boolean;
  /** When the right ends by itself. `null`: no end. Left out of a request, the end stays as it is. */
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
    this.hidePasswords = hidePasswords || false;
    this.manage = manage;
    this.expirationDate = expirationDate;
  }
}
