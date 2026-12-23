import {
  EVENT_GROUPS,
  eventTypesFor,
  groupsFor,
  IntegrationKind,
  planRules,
  readDestination,
  writeDestination,
} from "./event-integration";

describe("event integrations", () => {
  it("turns groups into event types and back", () => {
    const types = eventTypesFor(["accounts", "domains"]);
    expect(types).toContain(1000);
    expect(types).toContain(2000);
    expect(types).not.toContain(1100);
    expect(groupsFor(types.map((eventType) => ({ eventType })))).toEqual(["accounts", "domains"]);
  });

  it("uses one rule for all events", () => {
    expect(eventTypesFor("all")).toEqual([null]);
    expect(groupsFor([{ eventType: null }])).toBe("all");
  });

  it("covers each event with exactly one group", () => {
    for (const type of eventTypesFor(EVENT_GROUPS.map((g) => g.id))) {
      expect(EVENT_GROUPS.filter((g) => type! >= g.from && type! <= g.to)).toHaveLength(1);
    }
  });

  it("only changes what differs", () => {
    const existing = [
      { id: "a", eventType: 1000, template: "t" },
      { id: "b", eventType: 1001, template: "old" },
      { id: "c", eventType: 1100, template: "t" },
      { id: "d", eventType: 1000, template: "t" },
    ];
    expect(planRules(existing, [1000, 1001, 1002], "t")).toEqual({
      add: [1002],
      update: ["b"],
      remove: ["c", "d"],
    });
  });

  it("writes the configuration each target expects", () => {
    const target = { uri: " https://x.eu ", scheme: "Splunk", token: " s ", service: "" };
    expect(JSON.parse(writeDestination(IntegrationKind.Hec, target))).toEqual({
      Uri: "https://x.eu",
      Scheme: "Splunk",
      Token: "s",
    });
    expect(JSON.parse(writeDestination(IntegrationKind.Datadog, target))).toEqual({
      ApiKey: "s",
      Uri: "https://x.eu",
    });
    expect(JSON.parse(writeDestination(IntegrationKind.Webhook, { ...target, token: "" }))).toEqual(
      { Uri: "https://x.eu" },
    );
  });

  it("never shows a stored token and survives broken data", () => {
    expect(readDestination('{"Uri":"https://x.eu","Token":"***"}')).toMatchObject({
      uri: "https://x.eu",
      token: "",
    });
    expect(readDestination("no json").uri).toBe("");
  });
});
