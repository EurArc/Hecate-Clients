// The open list of the Phishing.Database project, https://github.com/Phishing-Database/Phishing.Database
export const PHISHING_PRIMARY_URL = "https://phish.co.za/latest/phishing-links-ACTIVE.txt";
// Incremental updates need a service of our own. Until it exists the manifest request fails and the
// data service falls back to downloading the full list whenever its checksum changes.
export const PHISHING_MANIFEST_URL = "https://eurarc.invalid/hecate/phishing/manifest.json";
export const PHISHING_PATCH_BASE_URL = "https://eurarc.invalid/hecate/phishing/";
export const PHISHING_CHECKSUM_URL =
  "https://raw.githubusercontent.com/Phishing-Database/checksums/refs/heads/master/phishing-links-ACTIVE.txt.md5";
