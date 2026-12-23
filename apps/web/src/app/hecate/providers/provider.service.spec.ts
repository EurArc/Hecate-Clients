import { parseEmails } from "./provider.service";

describe("parseEmails", () => {
  it("reads a pasted list in any common separation, once per address", () => {
    expect(parseEmails("a@x.example, B@x.example;\n c@x.example\tb@x.example ")).toEqual([
      "a@x.example",
      "b@x.example",
      "c@x.example",
    ]);
  });

  it("returns nothing for blank text", () => {
    expect(parseEmails(" \n ")).toEqual([]);
  });
});
