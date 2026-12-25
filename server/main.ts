// Starts the game server:  node server/main.ts [--local] [--ip 192.168.1.20] [--port 7788] [--open]
import { spawn } from 'node:child_process';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { isVirtual, lanAddresses } from './lan.ts';
import { Room } from './room.ts';
import { startWeb } from './web.ts';

const fail = (text: string): never => { console.error(`\n  ${text}\n`); process.exit(1); };
const { values: arg } = parseArgs({ options: { local: { type: 'boolean' }, ip: { type: 'string' }, port: { type: 'string', default: '7788' }, open: { type: 'boolean' } } });
const port = Number(arg.port); if (!Number.isInteger(port) || port < 1 || port > 65535) fail('--port must be a number from 1 to 65535');
const found = lanAddresses(), lan = arg.local ? { name: 'this PC only', ip: '127.0.0.1', bits: 8 } : arg.ip ? found.find(a => a.ip === arg.ip) : found[0];
if (!lan) fail(arg.ip ? `${arg.ip} is not a home-network address of this PC. Available: ${found.map(a => `${a.ip} (${a.name})`).join(', ') || 'none'}` : 'No home-network address found. Connect to your Wi-Fi, or use --local to play on this PC only.');
const room = new Room({ log: s => console.log(`  ${new Date().toLocaleTimeString()}  ${s}`) });
try { await startWeb({ ip: lan!.ip, bits: lan!.bits, port, dist: join(import.meta.dirname, '..', 'dist'), onSocket: (ws, ip) => room.connect(ws, ip) }); }
catch (e) { const x = e as NodeJS.ErrnoException; fail(x.code === 'EADDRINUSE' ? `Port ${port} is already in use. Is the game already running? Otherwise try --port ${port + 1}` : x.message); }
room.start(); const url = `http://${lan!.ip}:${port}/`;
console.log(`
  TARGET ACQUIRED server is running on ${lan!.name} (${lan!.ip})

  Everybody opens:  ${url}
                    Whoever joins first is the host.

  Close this window or press Ctrl+C to stop the game.
`);
if (!arg.local && isVirtual(lan!)) console.log('  Note: this looks like a virtual network adapter. If others cannot connect, pick another address with --ip.\n');
const others = found.filter(a => a.ip !== lan!.ip); if (!arg.local && !arg.ip && others.length) console.log(`  Other addresses on this PC: ${others.map(a => `${a.ip} (${a.name})`).join(', ')}\n`);
if (arg.open) { const [cmd, ...a] = process.platform === 'win32' ? ['rundll32', 'url.dll,FileProtocolHandler'] : [process.platform === 'darwin' ? 'open' : 'xdg-open']; spawn(cmd, [...a, url], { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); }
