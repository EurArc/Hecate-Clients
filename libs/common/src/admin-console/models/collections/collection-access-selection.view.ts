import { View } from "../../../models/view/view";

interface SelectionResponseLike {
  id: string;
  readOnly: boolean;
  hidePasswords: boolean;
  manage: boolean;
  expirationDate?: string | null;
}

export class CollectionAccessSelectionView extends View {
  readonly id: string;
  readonly readOnly: boolean;
  readonly hidePasswords: boolean;
  readonly manage: boolean;
  /** When the right ends by itself. `null` if it has no end. */
  readonly expirationDate: string | null;

  constructor(response: SelectionResponseLike) {
    super();
    this.id = response.id;
    this.readOnly = response.readOnly;
    this.hidePasswords = response.hidePasswords;
    this.manage = response.manage;
    this.expirationDate = response.expirationDate ?? null;
  }
}
