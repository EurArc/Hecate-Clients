import { durationChoices, durationText, ItemAccess } from "./access";
import { remainingMinutes } from "./access-panel.component";

describe("durationChoices", () => {
  it("offers nothing longer than the rule allows, but always the limit itself", () => {
    expect(durationChoices(90, 45)).toEqual([15, 30, 45, 60, 90]);
  });

  it("ignores a preferred duration above the limit", () => {
    expect(durationChoices(30, 60)).toEqual([15, 30]);
  });

  it("offers up to a week without a limit", () => {
    expect(durationChoices(null).at(-1)).toBe(7 * 24 * 60);
  });
});

it.each([
  [45, "hecateMinutes", 45],
  [90, "hecateMinutes", 90],
  [120, "hecateHours", 2],
  [60, "hecateHour", 1],
  [1440, "hecateDay", 1],
  [2880, "hecateDays", 2],
])("durationText(%s)", (minutes, key, count) => {
  expect(durationText(minutes)).toEqual({ key, count });
});

describe("remainingMinutes", () => {
  const running = (maxDurationMinutes: number | null) =>
    new ItemAccess({
      state: 3,
      startDate: "2026-12-22T10:00:00Z",
      endDate: "2026-12-22T11:00:00Z",
      maxDurationMinutes,
    });

  it("subtracts what the running access already takes", () => {
    expect(remainingMinutes(running(90))).toBe(30);
    expect(remainingMinutes(running(60))).toBe(0);
  });

  it("is null without a limit", () => {
    expect(remainingMinutes(running(null))).toBeNull();
  });
});
