declare module "proxy-from-env" {
  /** The proxy for the given address, or an empty string to connect directly. */
  export function getProxyForUrl(url: string): string;
}
