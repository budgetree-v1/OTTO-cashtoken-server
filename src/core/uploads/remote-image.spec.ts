import * as http from 'http';
import { AddressInfo } from 'net';
import { checkedUrl, downloadImage, isPublicAddress } from './remote-image';

it.each([
  '127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254',
  '100.64.0.1', '0.0.0.0', '::1', '::', 'fe80::1', 'fd00::1',
  '::ffff:127.0.0.1', '64:ff9b::7f00:1', '2002:7f00:1::', 'not an address',
])('does not treat %s as public', (address) => {
  expect(isPublicAddress(address)).toBe(false);
});

it.each(['8.8.8.8', '172.32.0.1', '2606:4700:4700::1111'])(
  'treats %s as public',
  (address) => expect(isPublicAddress(address)).toBe(true),
);

it.each([
  'ftp://example.com/a.png', 'file:///etc/passwd', 'http://127.0.0.1/a.png',
  'http://2130706433/a.png', 'http://[::1]/a.png', 'https://example.com:6379/a',
  'https://user:pass@example.com/a.png', 'nonsense',
])('refuses the link %s', (link) => {
  expect(() => checkedUrl(link)).toThrow('image link');
});

it('refuses a redirect into the private network', () => {
  const from = checkedUrl('https://example.com/a.png');
  expect(() => checkedUrl('http://169.254.169.254/latest', from)).toThrow('public');
  expect(checkedUrl('/b.png', from).href).toBe('https://example.com/b.png');
});

it('never connects to a name that points at this machine', async () => {
  const visited = jest.fn();
  const server = http.createServer((_req, res) => (visited(), res.end('x')));
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  expect((server.address() as AddressInfo).port).toBeGreaterThan(0);
  await expect(downloadImage('http://localhost/a.png', 100)).rejects.toThrow(
    'could not be downloaded',
  );
  expect(visited).not.toHaveBeenCalled();
  server.close();
});
