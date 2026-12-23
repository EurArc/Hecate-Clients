import { BaseResponse } from "@bitwarden/common/models/response/base.response";

/* Decrypted views. Names in the server's answers are encrypted with the organization key. */

export interface Project {
  id: string;
  name: string;
  revisionDate: string;
  write: boolean;
}

export interface SecretSummary {
  id: string;
  name: string;
  revisionDate: string;
  projects: { id: string; name: string }[];
  write: boolean;
}

export interface Secret extends SecretSummary {
  value: string;
  note: string;
}

export interface SecretVersion {
  id: string;
  value: string;
  date: string;
  editor: string;
}

export interface MachineAccount {
  id: string;
  name: string;
  revisionDate: string;
  accessToSecrets: number;
}

export interface AccessTokenInfo {
  id: string;
  name: string;
  expireAt: string | null;
  creationDate: string;
}

export type GranteeType = "user" | "group" | "serviceAccount" | "project";

/** Someone or something that has access, or could get it. */
export interface Grantee {
  type: GranteeType;
  id: string;
  name: string;
}

export interface Grant extends Grantee {
  write: boolean;
  /** `false` when the current user may not change this entry. The server keeps it as it is. */
  editable: boolean;
}

/** Reads any answer of the server without caring about upper or lower case field names. */
export class Row extends BaseResponse {
  constructor(data: unknown) {
    super(data);
  }

  get<T>(name: string): T {
    return this.getResponseProperty(name) as T;
  }

  list(name: string): Row[] {
    return ((this.getResponseProperty(name) as unknown[] | null) ?? []).map((d) => new Row(d));
  }
}
