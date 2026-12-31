import { lookup as dnsLookup, type LookupAddress } from 'dns';
import * as http from 'http';
import * as https from 'https';
import { BlockList, isIP } from 'net';
import { CustomHttpException } from '../exceptions';

const MAX_REDIRECTS = 3;
const TIMEOUT_MS = 8000;

const blocked = new BlockList();
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16], // also the metadata address of cloud servers
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 4],
  ['240.0.0.0', 4],
] as [string, number][]) {
  blocked.addSubnet(address, prefix, 'ipv4');
}
// Only 2000::/3 is public. These parts of it can lead to a private address
blocked.addSubnet('2001::', 32, 'ipv6');
blocked.addSubnet('2001:db8::', 32, 'ipv6');
blocked.addSubnet('2002::', 16, 'ipv6');
const globalIpv6 = new BlockList();
globalIpv6.addSubnet('2000::', 3, 'ipv6');

/** Whether an address is on the public internet, not in our own network. */
export function isPublicAddress(address: string): boolean {
  const version = isIP(address);
  if (version === 4) return !blocked.check(address, 'ipv4');
  return (
    version === 6 &&
    globalIpv6.check(address, 'ipv6') &&
    !blocked.check(address, 'ipv6')
  );
}

/** Resolves a name, and fails when any of its addresses is not public. */
const publicLookup = (hostname: string, options: any, callback: any) =>
  dnsLookup(hostname, { ...options, all: true }, (error, addresses) => {
    if (error) return callback(error);
    const found = addresses as unknown as LookupAddress[];
    if (!found.length || !found.every((row) => isPublicAddress(row.address))) {
      return callback(new Error('Not a public address'));
    }
    if (options.all) return callback(null, found);
    callback(null, found[0].address, found[0].family);
  });

const fail = (message: string) => new CustomHttpException(message);

/** The link as a URL we are willing to open, or an error. */
export function checkedUrl(link: string, base?: URL): URL {
  let url: URL;
  try {
    url = new URL(link, base);
  } catch {
    throw fail('The image link is not a valid web address');
  }
  const host = url.hostname.replace(/^\[|\]$/g, '');
  if (
    !['http:', 'https:'].includes(url.protocol) ||
    url.port || // empty for 80 and 443
    url.username ||
    url.password ||
    (isIP(host) && !isPublicAddress(host))
  ) {
    throw fail('The image link must be a public http or https address');
  }
  return url;
}

/**
 * Downloads an image someone linked to. The link comes from a user, so it must
 * not reach this server's own network: the address is checked at the moment of
 * connecting, and again for every redirect.
 */
export async function downloadImage(
  link: string,
  maxBytes: number,
): Promise<Buffer> {
  const signal = AbortSignal.timeout(TIMEOUT_MS);
  let url = checkedUrl(link);
  for (let i = 0; i <= MAX_REDIRECTS; i++) {
    const answer = await get(url, maxBytes, signal);
    if (Buffer.isBuffer(answer)) return answer;
    url = checkedUrl(answer.location, url);
  }
  throw fail('The image link redirects too often');
}

function get(
  url: URL,
  maxBytes: number,
  signal: AbortSignal,
): Promise<Buffer | { location: string }> {
  // The same words for every cause, so it can't be used to look around
  const unreachable = fail('The image could not be downloaded from its link');
  return new Promise((resolve, reject) => {
    const request = (url.protocol === 'https:' ? https : http).get(
      url,
      { lookup: publicLookup, signal, agent: false },
      (response) => {
        const { statusCode, headers } = response;
        if (statusCode >= 300 && statusCode < 400 && headers.location) {
          response.destroy();
          return resolve({ location: headers.location });
        }
        if (statusCode !== 200) {
          response.destroy();
          return reject(unreachable);
        }
        const chunks: Buffer[] = [];
        let size = 0;
        response.on('data', (chunk: Buffer) => {
          size += chunk.length;
          if (size > maxBytes) {
            response.destroy();
            reject(
              fail(
                `The linked image must be ${maxBytes / 1024 / 1024} MB or smaller`,
              ),
            );
          } else chunks.push(chunk);
        });
        response.on('end', () => resolve(Buffer.concat(chunks)));
        response.on('error', () => reject(unreachable));
      },
    );
    request.on('error', () => reject(unreachable));
  });
}
