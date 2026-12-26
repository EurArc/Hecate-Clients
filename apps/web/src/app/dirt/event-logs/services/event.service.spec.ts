import { mock } from "jest-mock-extended";
import { of } from "rxjs";

import { PolicyService } from "@bitwarden/common/admin-console/abstractions/policy/policy.service.abstraction";
import { AccountService } from "@bitwarden/common/auth/abstractions/account.service";
import { EventResponse, EventType } from "@bitwarden/common/dirt/event-logs";
import { I18nService } from "@bitwarden/common/platform/abstractions/i18n.service";

import { EventOptions, EventService } from "./event.service";

describe("EventService Send events", () => {
  let sut: EventService;

  // Echoes the key and appends each substitution arg, so assertions can detect whether an interactive
  // anchor (with its sentinel href) made it into the message vs. the plain human-readable copy.
  const i18n = mock<I18nService>();
  i18n.t.mockImplementation(
    (id: string, p1?: string, p2?: string) => `${id}${p1 ?? ""}${p2 ?? ""}`,
  );

  beforeEach(() => {
    const policyService = mock<PolicyService>();
    policyService.policies$.mockReturnValue(of([]));
    const accountService = mock<AccountService>();
    (accountService as any).activeAccount$ = of({ id: "user-id" });

    sut = new EventService(i18n, policyService, accountService);
  });

  const sendId = "send-1234-5678";
  const creatorId = "creator-9012-3456";

  function accessEvent(type: EventType): EventResponse {
    return { type, sendId, userId: creatorId, organizationId: "org" } as EventResponse;
  }

  it("renders a Send access message with clickable Send-id and creator links (sentinel hrefs)", async () => {
    const info = await sut.getEventInfo(accessEvent(EventType.Send_Accessed_Text));

    expect(info.message).toContain(`href="#send-events:${sendId}"`);
    expect(info.message).toContain(`href="#member-events:${creatorId}"`);
  });

  it("keeps the human-readable (export) message plain text", async () => {
    const info = await sut.getEventInfo(accessEvent(EventType.Send_Accessed_File));

    expect(info.humanReadableMessage).not.toContain("href");
    expect(info.humanReadableMessage).not.toContain("<a");
    expect(info.humanReadableMessage).toContain(sendId.substring(0, 8));
  });

  it("omits the Send id when hideSendId is set (Send-scoped dialog) but keeps the creator", async () => {
    const options = new EventOptions();
    options.hideSendId = true;

    const info = await sut.getEventInfo(accessEvent(EventType.Send_Accessed_Text), options);

    expect(info.message).not.toContain("#send-events:");
    expect(info.message).toContain(`href="#member-events:${creatorId}"`);
  });

  it("renders the creator id as plain text (no link) when the creator is not a linkable member", async () => {
    const options = new EventOptions();
    options.linkableMemberIds = new Set<string>(); // creator absent => not linkable

    const info = await sut.getEventInfo(accessEvent(EventType.Send_Accessed_Text), options);

    expect(info.message).toContain(`href="#send-events:${sendId}"`);
    expect(info.message).not.toContain("#member-events:");
    expect(info.message).toContain(creatorId.substring(0, 8));
  });

  it("keeps the creator id linked when the creator is a linkable member", async () => {
    const options = new EventOptions();
    options.linkableMemberIds = new Set<string>([creatorId]);

    const info = await sut.getEventInfo(accessEvent(EventType.Send_Accessed_File), options);

    expect(info.message).toContain(`href="#member-events:${creatorId}"`);
  });

  it("renders the Send id on a create event", async () => {
    const info = await sut.getEventInfo({
      type: EventType.Send_Created_Text,
      sendId,
      organizationId: "org",
    } as EventResponse);

    expect(info.message).toContain(`href="#send-events:${sendId}"`);
    expect(info.humanReadableMessage).not.toContain("href");
    expect(info.humanReadableMessage).toContain(sendId.substring(0, 8));
  });
});

describe("EventService shared folder terminology", () => {
  const i18n = mock<I18nService>();
  i18n.t.mockImplementation((id: string, p1?: string) => `${id}${p1 ?? ""}`);

  function createSut(): EventService {
    const policyService = mock<PolicyService>();
    policyService.policies$.mockReturnValue(of([]));
    const accountService = mock<AccountService>();
    (accountService as any).activeAccount$ = of({ id: "user-id" });

    return new EventService(i18n, policyService, accountService);
  }

  const cases: [EventType, string, Partial<EventResponse>][] = [
    [
      EventType.Collection_Created,
      "createdSharedFolderId",
      { collectionId: "collection-1", organizationId: "org" },
    ],
    [
      EventType.Collection_Updated,
      "editedSharedFolderId",
      { collectionId: "collection-1", organizationId: "org" },
    ],
    [
      EventType.Collection_Deleted,
      "deletedSharedFolderId",
      { collectionId: "collection-1", organizationId: "org" },
    ],
    [EventType.Cipher_UpdatedCollections, "editedSharedFoldersForItem", { cipherId: "cipher-1" }],
    [
      EventType.Organization_CollectionManagementUpdated,
      "modifiedSharedFolderManagement",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_CollectionManagement_LimitCollectionCreationEnabled,
      "limitSharedFolderCreationEnabled",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_CollectionManagement_LimitCollectionCreationDisabled,
      "limitSharedFolderCreationDisabled",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_CollectionManagement_LimitCollectionDeletionEnabled,
      "limitSharedFolderDeletionEnabled",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_CollectionManagement_LimitCollectionDeletionDisabled,
      "limitSharedFolderDeletionDisabled",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_CollectionManagement_AllowAdminAccessToAllCollectionItemsEnabled,
      "allowAdminAccessToAllSharedFolderItemsEnabled",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_CollectionManagement_AllowAdminAccessToAllCollectionItemsDisabled,
      "allowAdminAccessToAllSharedFolderItemsDisabled",
      { organizationId: "org" },
    ],
  ];

  it.each(cases)("uses the 'shared folder' key for %s", async (type, key, evFields) => {
    const sut = createSut();

    const info = await sut.getEventInfo({ type, ...evFields } as EventResponse);

    expect(info.humanReadableMessage).toContain(key);
  });
});

describe("EventService organization name personalization", () => {
  const i18n = mock<I18nService>();
  i18n.t.mockImplementation(
    (id: string, p1?: string, p2?: string) => `${id}|${p1 ?? ""}|${p2 ?? ""}`,
  );

  function createSut(): EventService {
    const policyService = mock<PolicyService>();
    policyService.policies$.mockReturnValue(of([]));
    const accountService = mock<AccountService>();
    (accountService as any).activeAccount$ = of({ id: "user-id" });

    return new EventService(i18n, policyService, accountService);
  }

  const orgName = "Acme Inc";

  // [EventType, fallbackKey, withNameKey, event response fields]
  const cases: [EventType, string, string, Partial<EventResponse>][] = [
    [
      EventType.ProviderOrganization_NameChanged,
      "editedOrganizationIdName",
      "editedOrganizationIdNameWithName",
      { providerOrganizationId: "po-1", providerId: "provider-1" },
    ],
    [
      EventType.ProviderOrganization_SeatsChanged,
      "changedSeatsForOrganizationId",
      "changedSeatsForOrganizationIdWithName",
      { providerOrganizationId: "po-1", providerId: "provider-1" },
    ],
    [
      EventType.Cipher_Shared,
      "movedItemIdToOrg",
      "movedItemIdToOrgWithName",
      { cipherId: "cipher-1", organizationId: "org" },
    ],
    [
      EventType.OrganizationUser_Revoked,
      "revokedUserId",
      "revokedUserIdWithOrgName",
      { organizationUserId: "ou-1", organizationId: "org" },
    ],
    [
      EventType.OrganizationUser_Restored,
      "restoredUserId",
      "restoredUserIdWithOrgName",
      { organizationUserId: "ou-1", organizationId: "org" },
    ],
    [
      EventType.OrganizationUser_Left,
      "userLeftOrganization",
      "userLeftOrganizationWithName",
      { organizationUserId: "ou-1", organizationId: "org" },
    ],
    [
      EventType.OrganizationUser_SelfRevoked,
      "userSelfRevokedOrganizationOwnership",
      "userSelfRevokedOrganizationOwnershipWithName",
      { organizationId: "org" },
    ],
    [
      EventType.OrganizationUser_Revoked_TwoFactorNonCompliance,
      "revokedUserIdTwoFactorNonCompliance",
      "revokedUserIdTwoFactorNonComplianceWithOrgName",
      { organizationUserId: "ou-1", organizationId: "org" },
    ],
    [
      EventType.OrganizationUser_Revoked_SingleOrganizationNonCompliance,
      "revokedUserIdSingleOrganizationNonCompliance",
      "revokedUserIdSingleOrganizationNonComplianceWithOrgName",
      { organizationUserId: "ou-1", organizationId: "org" },
    ],
    [
      EventType.Organization_Updated,
      "editedOrgSettings",
      "editedOrgSettingsWithName",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_PurgedVault,
      "purgedOrganizationVault",
      "purgedOrganizationVaultWithName",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_ClientExportedVault,
      "exportedOrganizationVault",
      "exportedOrganizationVaultWithName",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_ItemOrganization_Accepted,
      "userAcceptedTransfer",
      "userAcceptedTransferWithOrgName",
      { organizationId: "org" },
    ],
    [
      EventType.Organization_ItemOrganization_Declined,
      "revokedUserIdDeclinedTransfer",
      "revokedUserIdDeclinedTransferWithOrgName",
      { organizationUserId: "ou-1", organizationId: "org" },
    ],
    [
      EventType.ProviderOrganization_Created,
      "createdOrganizationId",
      "createdOrganizationIdWithName",
      { providerOrganizationId: "po-1", providerId: "provider-1" },
    ],
    [
      EventType.ProviderOrganization_Added,
      "addedOrganizationId",
      "addedOrganizationIdWithName",
      { providerOrganizationId: "po-1", providerId: "provider-1" },
    ],
    [
      EventType.ProviderOrganization_Removed,
      "unlinkedOrganizationId",
      "unlinkedOrganizationIdWithName",
      { providerOrganizationId: "po-1", providerId: "provider-1" },
    ],
    [
      EventType.ProviderOrganization_VaultAccessed,
      "accessedClientVault",
      "accessedClientVaultWithName",
      { providerOrganizationId: "po-1", providerId: "provider-1" },
    ],
  ];

  it.each(cases)(
    "uses the 'with name' key and interpolates the resolved organization name for %s",
    async (type, _fallbackKey, withNameKey, evFields) => {
      const sut = createSut();
      const options = new EventOptions();
      options.getOrganizationName = () => orgName;

      const info = await sut.getEventInfo({ type, ...evFields } as EventResponse, options);

      expect(info.humanReadableMessage).toContain(withNameKey);
      expect(info.humanReadableMessage).toContain(orgName);
    },
  );

  it.each(cases)(
    "falls back to the key without the name for %s when no org name resolver is provided",
    async (type, fallbackKey, withNameKey, evFields) => {
      const sut = createSut();

      const info = await sut.getEventInfo({ type, ...evFields } as EventResponse);

      expect(info.humanReadableMessage).toContain(`${fallbackKey}|`);
      expect(info.humanReadableMessage).not.toContain(withNameKey);
    },
  );

  it.each(cases)(
    "falls back to the key without the name for %s when the resolver returns undefined",
    async (type, fallbackKey, withNameKey, evFields) => {
      const sut = createSut();
      const options = new EventOptions();
      options.getOrganizationName = () => undefined;

      const info = await sut.getEventInfo({ type, ...evFields } as EventResponse, options);

      expect(info.humanReadableMessage).toContain(`${fallbackKey}|`);
      expect(info.humanReadableMessage).not.toContain(withNameKey);
    },
  );
});

describe("EventService shortcode escaping", () => {
  let sut: EventService;

  const i18n = mock<I18nService>();
  i18n.t.mockImplementation(
    (id: string, p1?: string, p2?: string) => `${id}${p1 ?? ""}${p2 ?? ""}`,
  );

  beforeEach(() => {
    const policyService = mock<PolicyService>();
    policyService.policies$.mockReturnValue(of([]));
    const accountService = mock<AccountService>();
    (accountService as any).activeAccount$ = of({ id: "user-id" });

    sut = new EventService(i18n, policyService, accountService);
  });

  // getShortId only keeps the first 8 characters, so the payloads below are crafted so those first
  // 8 characters are HTML-significant. "<script>" is exactly 8 characters.
  const scriptId = "<script>alert(1)";
  const ampId = "a&b<c>def-tail"; // first 8 chars: a&b<c>de

  it("escapes the id in the plain (unlinked) cipher shortcode", async () => {
    // organizationId == null forces the non-anchor `<code>` branch of formatCipherId
    const info = await sut.getEventInfo({
      type: EventType.Cipher_Created,
      cipherId: scriptId,
      organizationId: null,
    } as EventResponse);

    expect(info.message).toContain("<code>&lt;script&gt;</code>");
    expect(info.message).not.toContain("<script>");
  });

  it("escapes ampersands and angle brackets in the plain cipher shortcode", async () => {
    const info = await sut.getEventInfo({
      type: EventType.Cipher_Created,
      cipherId: ampId,
      organizationId: null,
    } as EventResponse);

    expect(info.message).toContain("<code>a&amp;b&lt;c&gt;de</code>");
  });

  it("escapes the id inside the linked (anchor) cipher shortcode", async () => {
    // organizationId set + default cipherInfo=true routes through makeAnchor
    const info = await sut.getEventInfo({
      type: EventType.Cipher_Created,
      cipherId: scriptId,
      organizationId: "org",
    } as EventResponse);

    // The rendered id lives in the <code> child and must be escaped, even though the raw id still
    // appears inside the (attribute-quoted) href.
    expect(info.message).toContain("<code>&lt;script&gt;</code>");
  });

  it("escapes the creator id in the plain (non-linkable member) send shortcode", async () => {
    const options = new EventOptions();
    options.linkableMemberIds = new Set<string>(); // creator absent => not linkable => plain text

    const info = await sut.getEventInfo(
      {
        type: EventType.Send_Accessed_Text,
        sendId: "send-1234-5678",
        userId: scriptId,
        organizationId: "org",
      } as EventResponse,
      options,
    );

    expect(info.message).toContain("<code>&lt;script&gt;</code>");
    expect(info.message).not.toContain("<code><script></code>");
  });
});

describe("EventService provider member events", () => {
  const i18n = mock<I18nService>();
  i18n.t.mockImplementation((id: string, p1?: string) => `${id}${p1 ?? ""}`);
  let sut: EventService;

  beforeEach(() => {
    const policyService = mock<PolicyService>();
    policyService.policies$.mockReturnValue(of([]));
    const accountService = mock<AccountService>();
    (accountService as any).activeAccount$ = of({ id: "user-id" });
    sut = new EventService(i18n, policyService, accountService);
  });

  const providerId = "aaaa1111-2222-3333-4444-555566667777";
  const providerUserId = "bbbb1111-2222-3333-4444-555566667777";

  it.each([
    [EventType.ProviderUser_Reinvited, "resentInviteToUserId"],
    [EventType.ProviderUser_Accepted, "acceptedInvitationUserId"],
  ])("renders %s with the provider member's short id", async (type, key) => {
    const info = await sut.getEventInfo({ type, providerId, providerUserId } as EventResponse);

    expect(info.message).toContain(key);
    expect(info.message).toContain(`href="#/providers/${providerId}/manage/`);
    expect(info.message).toContain("search=bbbb1111");
    expect(info.humanReadableMessage).toBe(`${key}bbbb1111`);
  });
});

describe("EventService invite reminder and resend events", () => {
  let sut: EventService;

  const i18n = mock<I18nService>();
  i18n.t.mockImplementation((id: string, p1?: string) => `${id}${p1 ?? ""}`);

  beforeEach(() => {
    const policyService = mock<PolicyService>();
    policyService.policies$.mockReturnValue(of([]));
    const accountService = mock<AccountService>();
    (accountService as any).activeAccount$ = of({ id: "user-id" });

    sut = new EventService(i18n, policyService, accountService);
  });

  const organizationUserId = "7c1d2e3f-1111-2222-3333-444455556666";

  it.each([
    [EventType.OrganizationUser_InviteReminderSent, "sentInviteReminderToUserId"],
    [EventType.OrganizationUser_Reinvited, "resentInviteToUserId"],
  ])("renders %s with the member's short id", async (type, key) => {
    const info = await sut.getEventInfo({
      type,
      organizationUserId,
      organizationId: "org-1111-2222",
    } as EventResponse);

    expect(info.message).toContain(key);
    expect(info.message).toContain(organizationUserId.substring(0, 8));
    expect(info.humanReadableMessage).toBe(`${key}${organizationUserId.substring(0, 8)}`);
  });
});

describe("EventService provider links", () => {
  let sut: EventService;

  const i18n = mock<I18nService>();
  i18n.t.mockImplementation((id: string, p1?: string) => `${id}${p1 ?? ""}`);

  beforeEach(() => {
    const policyService = mock<PolicyService>();
    policyService.policies$.mockReturnValue(of([]));
    const accountService = mock<AccountService>();
    (accountService as any).activeAccount$ = of({ id: "user-id" });

    sut = new EventService(i18n, policyService, accountService);
  });

  const providerId = "aaaa1111-2222-3333-4444-555566667777";
  const providerUserId = "bbbb1111-2222-3333-4444-555566667777";
  const providerOrganizationId = "cccc1111-2222-3333-4444-555566667777";

  it("links a provider member id to the provider members page", async () => {
    const info = await sut.getEventInfo({
      type: EventType.ProviderUser_Invited,
      providerId,
      providerUserId,
    } as EventResponse);

    expect(info.message).toContain(
      `href="#/providers/${providerId}/manage/members?search=bbbb1111&amp;viewEvents=${providerUserId}"`,
    );
  });

  it("links a client organization id to the provider clients page", async () => {
    const info = await sut.getEventInfo({
      type: EventType.ProviderOrganization_Added,
      providerId,
      providerOrganizationId,
    } as EventResponse);

    expect(info.message).toContain(`href="#/providers/${providerId}/clients?search=cccc1111"`);
  });
});
