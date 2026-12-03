import { lookup } from 'node:dns/promises';
import { get as httpGet, type IncomingMessage } from 'node:http';
import { get as httpsGet } from 'node:https';
import { BlockList } from 'node:net';
import { MediaError } from './media-http.ts';

const blocked = new BlockList();
for (const [network, bits] of [
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24],
  ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24],
  ['203.0.113.0', 24], ['224.0.0.0', 4], ['240.0.0.0', 4],
] as const) blocked.addSubnet(network, bits, 'ipv4');

export async function openRemoteImage(input: string, clientSignal: AbortSignal) {
  const signal = AbortSignal.any([clientSignal, AbortSignal.timeout(20_000)]);
  let next = input;
  for (let redirects = 0; redirects <= 4; redirects++) {
    let url: URL;
    try { url = new URL(next); }
    catch { throw new MediaError(400, 'Enter a valid HTTP or HTTPS image URL.'); }

    const secure = url.protocol === 'https:';
    if ((!secure && url.protocol !== 'http:') || url.port || url.username || url.password) {
      throw new MediaError(400, 'Use a public HTTP or HTTPS image URL on the default port.');
    }
    try {
      // Resolve and pin a public IPv4 address for this request, including each redirect.
      const addresses = await lookup(url.hostname, { all: true, family: 4 });
      if (!addresses.length || addresses.some(({ address }) => blocked.check(address, 'ipv4'))) {
        throw new MediaError(400, 'The image URL must point to a public host.');
      }
      const response = await new Promise<IncomingMessage>((resolve, reject) => {
        (secure ? httpsGet : httpGet)(url, {
          signal, agent: false, family: 4,
          lookup: (_hostname, _options, done) => done(null, addresses[0].address, 4),
          headers: { Accept: 'image/*' },
        }, resolve).on('error', reject);
      });
      if ([301, 302, 303, 307, 308].includes(response.statusCode ?? 0) && response.headers.location) {
        response.destroy();
        next = new URL(response.headers.location, url).href;
        continue;
      }
      if (response.statusCode !== 200) {
        response.destroy();
        throw new MediaError(422, 'The image host returned an error.');
      }
      const rawName = url.pathname.split('/').at(-1) || 'imported-image';
      let filename = rawName;
      try { filename = decodeURIComponent(rawName); } catch { /* Use the URL spelling. */ }
      return { stream: response, filename };
    } catch (error) {
      if (error instanceof MediaError) throw error;
      throw new MediaError(422, 'The image host could not be reached.');
    }
  }
  throw new MediaError(422, 'The image URL redirected too many times.');
}
