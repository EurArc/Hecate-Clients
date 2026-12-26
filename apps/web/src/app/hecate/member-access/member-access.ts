import { BaseResponse } from "@bitwarden/common/models/response/base.response";

/** One way a member reaches a collection: directly or through a group. */
export class MemberAccessResponse extends BaseResponse {
  userGuid: string;
  userName: string;
  email: string;
  twoFactorEnabled: boolean;
  accountRecoveryEnabled: boolean;
  usesKeyConnector: boolean;
  collectionId: string | null;
  /** Encrypted with the organization key. */
  collectionName: string | null;
  groupId: string | null;
  groupName: string | null;
  readOnly: boolean;
  hidePasswords: boolean;
  manage: boolean;
  /** When this way ends by itself. */
  expirationDate: string | null;
  cipherIds: string[];

  constructor(response: any) {
    super(response);
    this.userGuid = this.getResponseProperty("UserGuid");
    this.userName = this.getResponseProperty("UserName") ?? "";
    this.email = this.getResponseProperty("Email") ?? "";
    this.twoFactorEnabled = this.getResponseProperty("TwoFactorEnabled") ?? false;
    this.accountRecoveryEnabled = this.getResponseProperty("AccountRecoveryEnabled") ?? false;
    this.usesKeyConnector = this.getResponseProperty("UsesKeyConnector") ?? false;
    this.collectionId = this.getResponseProperty("CollectionId") ?? null;
    this.collectionName = this.getResponseProperty("CollectionName") ?? null;
    this.groupId = this.getResponseProperty("GroupId") ?? null;
    this.groupName = this.getResponseProperty("GroupName") ?? null;
    this.readOnly = this.getResponseProperty("ReadOnly") ?? false;
    this.hidePasswords = this.getResponseProperty("HidePasswords") ?? false;
    this.manage = this.getResponseProperty("Manage") ?? false;
    this.expirationDate = this.getResponseProperty("ExpirationDate") ?? null;
    this.cipherIds = this.getResponseProperty("CipherIds") ?? [];
  }
}

export interface MemberAccess {
  id: string;
  name: string;
  email: string;
  twoFactorEnabled: boolean;
  accountRecoveryEnabled: boolean;
  groupCount: number;
  collectionCount: number;
  itemCount: number;
  access: MemberAccessResponse[];
}

/** Groups the access rows by member. An item that is reachable in several ways counts once. */
export function summarizeMemberAccess(rows: MemberAccessResponse[]): MemberAccess[] {
  const byMember = new Map<string, MemberAccessResponse[]>();
  for (const row of rows) {
    const key = row.userGuid ?? row.email;
    byMember.set(key, [...(byMember.get(key) ?? []), row]);
  }
  return [...byMember].map(([id, access]) => ({
    id,
    name: access[0].userName || access[0].email,
    email: access[0].email,
    twoFactorEnabled: access[0].twoFactorEnabled,
    accountRecoveryEnabled: access[0].accountRecoveryEnabled,
    groupCount: countDistinct(access.map((a) => a.groupId)),
    collectionCount: countDistinct(access.map((a) => a.collectionId)),
    itemCount: countDistinct(access.flatMap((a) => a.cipherIds)),
    access,
  }));
}

/** The translation key for a collection permission. */
export function permissionKey(
  access: Pick<MemberAccessResponse, "readOnly" | "hidePasswords" | "manage">,
): string {
  if (access.manage) {
    return "manageCollection";
  }
  if (access.readOnly) {
    return access.hidePasswords ? "viewItemsHidePass" : "viewItems";
  }
  return access.hidePasswords ? "editItemsHidePass" : "editItems";
}

function countDistinct(values: (string | null)[]): number {
  return new Set(values.filter((v) => v != null)).size;
}
