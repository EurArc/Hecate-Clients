export class OrganizationCollectionManagementUpdateRequest {
  limitCollectionCreation: boolean;
  limitCollectionDeletion: boolean;
  limitItemDeletion: boolean;
  limitItemTransfer: boolean;
  allowAdminAccessToAllCollectionItems: boolean;

  constructor(c: {
    limitCollectionCreation: boolean;
    limitCollectionDeletion: boolean;
    limitItemDeletion: boolean;
    limitItemTransfer: boolean;
    allowAdminAccessToAllCollectionItems: boolean;
  }) {
    this.limitCollectionCreation = c.limitCollectionCreation;
    this.limitCollectionDeletion = c.limitCollectionDeletion;
    this.limitItemDeletion = c.limitItemDeletion;
    this.limitItemTransfer = c.limitItemTransfer;
    this.allowAdminAccessToAllCollectionItems = c.allowAdminAccessToAllCollectionItems;
  }
}
