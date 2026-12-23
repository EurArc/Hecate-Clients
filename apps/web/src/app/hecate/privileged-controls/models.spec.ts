import { describeSchedule, isNetwork, parseNetworks, parseSchedule } from "./models";

describe("schedules", () => {
  it.each([
    ["none", "", { type: 0, value: null }],
    ["6h", "", { type: 1, value: "6h" }],
    ["interval", "12", { type: 2, value: 720 }],
    ["cron", "0 0 3 * * ?", { type: 3, value: "0 0 3 * * ?" }],
  ])("%s %s survives the way to the server and back", (choice, custom, schedule) => {
    expect(parseSchedule(choice, custom)).toEqual(schedule);
    expect(describeSchedule(schedule)).toEqual({ choice, custom });
  });

  it.each([
    ["interval", "0"],
    ["interval", "1.5"],
    ["interval", ""],
    ["cron", "0 3 * * *"],
  ])("rejects %s '%s'", (choice, custom) => {
    expect(parseSchedule(choice, custom)).toBeNull();
  });
});

describe("networks", () => {
  it.each(["10.0.0.0/8", "192.168.1.5/32", "2001:db8::/32", "::1/128"])("accepts %s", (text) => {
    expect(isNetwork(text)).toBe(true);
  });

  it.each([
    "10.0.0.0/33",
    "10.0.0/8",
    "300.1.1.1/8",
    "office",
    "10.0.0.0/8/8",
    "2001:zz::/32",
    "/8",
  ])("rejects %s", (text) => {
    expect(isNetwork(text)).toBe(false);
  });

  it("reads one network per line and completes single addresses", () => {
    expect(parseNetworks("10.0.0.0/8\n 192.168.1.5, ::1\n\n")).toEqual([
      "10.0.0.0/8",
      "192.168.1.5/32",
      "::1/128",
    ]);
  });
});
