/**
 * `on`: fully usable. `frozen`: runs as it was set up, but can't be changed or extended.
 * `off`: no license.
 */
export type EnterpriseFeatureState = "on" | "frozen" | "off";

/** The state of each licensed feature of an organization, by name, such as `sso` or `roles`. */
export type EnterpriseFeatures = Record<string, EnterpriseFeatureState | undefined>;
