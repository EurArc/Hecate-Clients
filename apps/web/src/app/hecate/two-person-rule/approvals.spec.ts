import { ApprovalResponse, readList, sortApprovals } from "./approvals";

describe("approvals", () => {
  it.each([[[1, 2]], [{ data: [1, 2] }], [{ Data: [1, 2] }]])(
    "reads the list in %j",
    (response) => {
      expect(readList(response)).toEqual([1, 2]);
    },
  );

  it("reads nothing from an empty answer", () => {
    expect(readList(null)).toEqual([]);
  });

  it("shows open requests first and then the newest", () => {
    const approval = (id: string, approved: boolean, creationDate: string) =>
      new ApprovalResponse({ id, approved, creationDate });
    const sorted = sortApprovals([
      approval("approved", true, "2026-12-03"),
      approval("old", false, "2026-12-01"),
      approval("new", false, "2026-12-02"),
    ]);
    expect(sorted.map((a) => a.id)).toEqual(["new", "old", "approved"]);
  });
});
