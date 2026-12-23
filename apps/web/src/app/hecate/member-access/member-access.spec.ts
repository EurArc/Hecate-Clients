import { MemberAccessResponse, permissionKey, summarizeMemberAccess } from "./member-access";

const row = (data: object) =>
  new MemberAccessResponse({ UserGuid: "anna", Email: "a@x.eu", ...data });

describe("member access report", () => {
  it("counts items, groups and collections once per member", () => {
    const [anna, ben] = summarizeMemberAccess([
      row({ UserName: "Anna", CollectionId: "c1", GroupId: "g1", CipherIds: ["1", "2"] }),
      row({ UserName: "Anna", CollectionId: "c1", CipherIds: ["1", "2"] }),
      row({ UserName: "Anna", CollectionId: "c2", GroupId: "g1", CipherIds: ["2", "3"] }),
      row({ UserGuid: "ben", Email: "b@x.eu" }),
    ]);
    expect(anna).toMatchObject({ name: "Anna", itemCount: 3, groupCount: 1, collectionCount: 2 });
    expect(ben).toMatchObject({ name: "b@x.eu", itemCount: 0, groupCount: 0, collectionCount: 0 });
  });

  it.each([
    [{ manage: true, readOnly: false, hidePasswords: false }, "manageCollection"],
    [{ manage: false, readOnly: true, hidePasswords: false }, "viewItems"],
    [{ manage: false, readOnly: true, hidePasswords: true }, "viewItemsHidePass"],
    [{ manage: false, readOnly: false, hidePasswords: false }, "editItems"],
    [{ manage: false, readOnly: false, hidePasswords: true }, "editItemsHidePass"],
  ])("names the permission %p", (access, key) => {
    expect(permissionKey(access)).toBe(key);
  });
});
