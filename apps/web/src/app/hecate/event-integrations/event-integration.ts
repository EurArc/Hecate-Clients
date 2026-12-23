import { EventType } from "@bitwarden/common/dirt/event-logs";
import { BaseResponse } from "@bitwarden/common/models/response/base.response";

export const IntegrationKind = Object.freeze({
  Webhook: 4,
  Hec: 5,
  Datadog: 6,
} as const);
export type IntegrationKind = (typeof IntegrationKind)[keyof typeof IntegrationKind];

export class EventIntegrationResponse extends BaseResponse {
  id: string = this.getResponseProperty("Id");
  type: number = this.getResponseProperty("Type");
  /** JSON as text. The server masks tokens. */
  configuration: string | null = this.getResponseProperty("Configuration") ?? null;
}

export class EventRuleResponse extends BaseResponse {
  id: string = this.getResponseProperty("Id");
  /** `null` stands for every event. */
  eventType: number | null = this.getResponseProperty("EventType") ?? null;
  template: string | null = this.getResponseProperty("Template") ?? null;
}

/** Event groups that can be switched on separately. Bounds are inclusive. */
export const EVENT_GROUPS: { id: string; label: string; from: number; to: number }[] = [
  { id: "accounts", label: "hecateEventsAccounts", from: 1000, to: 1099 },
  { id: "items", label: "items", from: 1100, to: 1299 },
  { id: "collections", label: "collections", from: 1300, to: 1399 },
  { id: "groups", label: "groups", from: 1400, to: 1499 },
  { id: "members", label: "members", from: 1500, to: 1599 },
  { id: "organization", label: "organization", from: 1600, to: 1999 },
  { id: "domains", label: "claimedDomains", from: 2000, to: 2099 },
  { id: "secrets", label: "secretsManager", from: 2100, to: 2399 },
  { id: "phishing", label: "hecateEventsPhishing", from: 2400, to: 2499 },
  { id: "sends", label: "send", from: 2500, to: 2599 },
  { id: "controls", label: "hecatePrivilegedControls", from: 2600, to: 2699 },
  { id: "safety", label: "hecateEventsSafety", from: 9000, to: 9099 },
];

const ALL_EVENTS = Object.values(EventType).filter((v): v is EventType => typeof v === "number");

/** The event types behind the chosen groups. `[null]` stands for every event. */
export function eventTypesFor(groups: string[] | "all"): (number | null)[] {
  if (groups === "all") {
    return [null];
  }
  const chosen = EVENT_GROUPS.filter((g) => groups.includes(g.id));
  return ALL_EVENTS.filter((type) => chosen.some((g) => type >= g.from && type <= g.to));
}

export function groupsFor(rules: Pick<EventRuleResponse, "eventType">[]): string[] | "all" {
  if (rules.some((rule) => rule.eventType == null)) {
    return "all";
  }
  return EVENT_GROUPS.filter((g) =>
    rules.some((rule) => rule.eventType! >= g.from && rule.eventType! <= g.to),
  ).map((g) => g.id);
}

export interface RuleChanges {
  add: (number | null)[];
  update: string[];
  remove: string[];
}

/** What has to change on the server so that exactly the wanted events are sent with this template. */
export function planRules(
  existing: Pick<EventRuleResponse, "id" | "eventType" | "template">[],
  wanted: (number | null)[],
  template: string | null,
): RuleChanges {
  const seen = new Set<number | null>();
  const changes: RuleChanges = { add: [], update: [], remove: [] };
  for (const rule of existing) {
    if (!wanted.includes(rule.eventType) || seen.has(rule.eventType)) {
      changes.remove.push(rule.id);
      continue;
    }
    seen.add(rule.eventType);
    if (rule.template !== template) {
      changes.update.push(rule.id);
    }
  }
  changes.add = wanted.filter((type) => !seen.has(type));
  return changes;
}

export interface Destination {
  uri: string;
  scheme: string;
  token: string;
  service: string;
}

export function readDestination(configuration: string | null): Destination {
  let json: Record<string, string | undefined> = {};
  try {
    json = JSON.parse(configuration ?? "{}") ?? {};
  } catch {
    // Shown as empty, so the admin can enter it again.
  }
  return {
    uri: json.Uri ?? "",
    scheme: json.Scheme ?? "Bearer",
    token: "", // Never prefilled: the server only returns a masked value.
    service: json.Service ?? "",
  };
}

export function writeDestination(kind: IntegrationKind, destination: Destination): string {
  const uri = destination.uri.trim();
  const token = destination.token.trim();
  switch (kind) {
    case IntegrationKind.Datadog:
      return JSON.stringify({ ApiKey: token, Uri: uri });
    case IntegrationKind.Hec:
      return JSON.stringify({
        Uri: uri,
        Scheme: destination.scheme,
        Token: token,
        Service: destination.service.trim() || undefined,
      });
    default:
      return JSON.stringify(token ? { Uri: uri, Scheme: "Bearer", Token: token } : { Uri: uri });
  }
}

/** Placeholders are filled in by the server, `#EventMessage#` is the whole event as JSON. */
export const DEFAULT_TEMPLATES: Record<IntegrationKind, string> = {
  [IntegrationKind.Webhook]: "#EventMessage#",
  [IntegrationKind.Hec]: '{"event":#EventMessage#,"source":"hecate","sourcetype":"_json"}',
  [IntegrationKind.Datadog]: '{"ddsource":"hecate","service":"hecate","message":#EventMessage#}',
};
