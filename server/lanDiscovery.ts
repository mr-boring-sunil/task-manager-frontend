import dgram from 'dgram';
import dns from 'dns';
import http from 'http';
import os from 'os';

export interface LanDiscoveredHost {
  host: string;
  ip: string;
  hostname: string;
  nodeId: string;
  port: number;
  uptime?: number;
}

const DEFAULT_PORT = 5000;
const MDNS_ADDR = '224.0.0.251';
const MDNS_PORT = 5353;

function stripLocalSuffix(name: string): string {
  return name.trim().replace(/\.+$/, '').replace(/\.local$/i, '');
}

function isPrivateLanIpv4(ip: string): boolean {
  const parts = ip.split('.').map((n) => parseInt(n, 10));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return false;
  if (parts[0] === 10) return true;
  if (parts[0] === 192 && parts[1] === 168) return true;
  if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
  return false;
}

function encodeDnsName(name: string): Buffer {
  const parts = name.replace(/\.+$/, '').split('.');
  const chunks: Buffer[] = [];
  for (const part of parts) {
    const label = Buffer.from(part, 'utf8');
    chunks.push(Buffer.from([label.length]), label);
  }
  chunks.push(Buffer.from([0]));
  return Buffer.concat(chunks);
}

function decodeDnsName(buf: Buffer, offset: number): { name: string; nextOffset: number } {
  const labels: string[] = [];
  let cursor = offset;
  let jumped = false;
  let nextOffset = offset;
  let safety = 0;

  while (cursor < buf.length && safety < 64) {
    safety++;
    const len = buf[cursor];
    if (len === 0) {
      if (!jumped) nextOffset = cursor + 1;
      break;
    }
    if ((len & 0xc0) === 0xc0) {
      if (cursor + 1 >= buf.length) break;
      const ptr = ((len & 0x3f) << 8) | buf[cursor + 1];
      if (!jumped) nextOffset = cursor + 2;
      cursor = ptr;
      jumped = true;
      continue;
    }
    cursor++;
    if (cursor + len > buf.length) break;
    labels.push(buf.subarray(cursor, cursor + len).toString('utf8'));
    cursor += len;
    if (!jumped) nextOffset = cursor;
  }

  return { name: labels.join('.'), nextOffset };
}

function buildMdnsPtrQuery(serviceName: string): Buffer {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(0, 0); // ID
  header.writeUInt16BE(0, 2); // Standard query
  header.writeUInt16BE(1, 4); // QDCOUNT = 1
  const qname = encodeDnsName(serviceName);
  const questionFooter = Buffer.alloc(4);
  questionFooter.writeUInt16BE(12, 0); // QTYPE = PTR
  questionFooter.writeUInt16BE(1, 2); // QCLASS = IN
  return Buffer.concat([header, qname, questionFooter]);
}

function parseMdnsResponse(buf: Buffer): Array<{ host: string; port: number }> {
  const found: Array<{ host: string; port: number }> = [];
  if (buf.length < 12) return found;

  const qdCount = buf.readUInt16BE(4);
  const anCount = buf.readUInt16BE(6);
  const nsCount = buf.readUInt16BE(8);
  const arCount = buf.readUInt16BE(10);
  const totalRr = anCount + nsCount + arCount;

  let offset = 12;
  for (let i = 0; i < qdCount && offset < buf.length; i++) {
    const q = decodeDnsName(buf, offset);
    offset = q.nextOffset + 4;
  }

  const aRecords = new Map<string, string>();
  const srvRecords: Array<{ target: string; port: number }> = [];

  for (let i = 0; i < totalRr && offset + 10 <= buf.length; i++) {
    const rrName = decodeDnsName(buf, offset);
    offset = rrName.nextOffset;
    if (offset + 10 > buf.length) break;

    const rrType = buf.readUInt16BE(offset);
    const rdLength = buf.readUInt16BE(offset + 8);
    offset += 10;
    if (offset + rdLength > buf.length) break;

    if (rrType === 1 && rdLength === 4) {
      // A record
      const ip = `${buf[offset]}.${buf[offset + 1]}.${buf[offset + 2]}.${buf[offset + 3]}`;
      aRecords.set(stripLocalSuffix(rrName.name).toLowerCase(), ip);
    } else if (rrType === 33 && rdLength > 6) {
      // SRV record
      const port = buf.readUInt16BE(offset + 4);
      const target = decodeDnsName(buf, offset + 6).name;
      srvRecords.push({ target: stripLocalSuffix(target), port });
    }

    offset += rdLength;
  }

  for (const srv of srvRecords) {
    const ip = aRecords.get(srv.target.toLowerCase());
    if (ip) {
      found.push({ host: ip, port: srv.port || DEFAULT_PORT });
    }
    if (srv.target) {
      found.push({ host: srv.target, port: srv.port || DEFAULT_PORT });
    }
  }

  for (const ip of aRecords.values()) {
    found.push({ host: ip, port: DEFAULT_PORT });
  }

  return found;
}

async function queryMdnsTaskManagers(timeoutMs = 1100): Promise<Array<{ host: string; port: number }>> {
  return new Promise((resolve) => {
    const discovered: Array<{ host: string; port: number }> = [];
    let settled = false;

    const finish = (socket?: dgram.Socket) => {
      if (settled) return;
      settled = true;
      try {
        socket?.close();
      } catch (_) {}
      resolve(discovered);
    };

    let socket: dgram.Socket;
    try {
      socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    } catch (_) {
      resolve([]);
      return;
    }

    const timer = setTimeout(() => finish(socket), timeoutMs);

    socket.on('error', () => {
      clearTimeout(timer);
      finish(socket);
    });

    socket.on('message', (msg) => {
      try {
        discovered.push(...parseMdnsResponse(msg));
      } catch (_) {}
    });

    socket.bind(0, () => {
      try {
        socket.setMulticastTTL(255);
        const query = buildMdnsPtrQuery('_taskmanager._tcp.local');
        socket.send(query, 0, query.length, MDNS_PORT, MDNS_ADDR);
      } catch (_) {
        clearTimeout(timer);
        finish(socket);
      }
    });
  });
}

function getLocalSubnetTargets(port = DEFAULT_PORT): Array<{ host: string; port: number }> {
  const targets: Array<{ host: string; port: number }> = [];
  const seen = new Set<string>();
  const add = (host: string) => {
    const key = `${host}:${port}`;
    if (!seen.has(key)) {
      seen.add(key);
      targets.push({ host, port });
    }
  };

  add('localhost');

  const ifaces = os.networkInterfaces();
  for (const entries of Object.values(ifaces)) {
    if (!entries) continue;
    for (const info of entries) {
      if (info.family !== 'IPv4' || info.internal) continue;
      if (!isPrivateLanIpv4(info.address)) continue;

      const octets = info.address.split('.');
      const prefix = `${octets[0]}.${octets[1]}.${octets[2]}`;
      for (let i = 1; i <= 254; i++) {
        add(`${prefix}.${i}`);
      }
    }
  }

  return targets;
}

function probeHealthHttp(host: string, port: number, timeoutMs = 650): Promise<LanDiscoveredHost | null> {
  return new Promise((resolve) => {
    let settled = false;
    const done = (val: LanDiscoveredHost | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };

    const req = http.get(
      {
        host,
        port,
        path: '/health',
        timeout: timeoutMs,
        headers: { Accept: 'application/json' },
      },
      (res) => {
        if (res.statusCode !== 200) {
          res.resume();
          done(null);
          return;
        }
        let body = '';
        res.on('data', (chunk) => {
          body += chunk;
          if (body.length > 8192) {
            req.destroy();
            done(null);
          }
        });
        res.on('end', () => {
          try {
            const json = JSON.parse(body);
            if (json?.success === true && json?.data?.status === 'healthy') {
              const rawHostname = stripLocalSuffix(String(json.data.hostname || host));
              const nodeId = String(json.data.nodeId || rawHostname || host);
              done({
                host,
                ip: host,
                hostname: rawHostname || host,
                nodeId,
                port,
                uptime: typeof json.data.uptime === 'number' ? json.data.uptime : undefined,
              });
              return;
            }
          } catch (_) {}
          done(null);
        });
      }
    );

    req.on('error', () => done(null));
    req.on('timeout', () => {
      req.destroy();
      done(null);
    });
  });
}

async function canResolveAndReach(hostname: string, port: number): Promise<boolean> {
  if (!hostname || hostname === 'localhost' || isPrivateLanIpv4(hostname)) {
    return false;
  }
  const resolved = await new Promise<boolean>((resolve) => {
    dns.lookup(hostname, (err) => resolve(!err));
  });
  if (!resolved) return false;
  const check = await probeHealthHttp(hostname, port, 800);
  return check !== null;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let idx = 0;

  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (idx < items.length) {
      const current = idx++;
      results[current] = await worker(items[current]);
    }
  });

  await Promise.all(runners);
  return results;
}

export async function discoverLanDevices(port = DEFAULT_PORT): Promise<LanDiscoveredHost[]> {
  const [mdnsTargets, subnetTargets] = await Promise.all([
    queryMdnsTaskManagers(),
    Promise.resolve(getLocalSubnetTargets(port)),
  ]);

  const targetMap = new Map<string, { host: string; port: number }>();
  for (const t of [...mdnsTargets, ...subnetTargets]) {
    const cleanHost = stripLocalSuffix(t.host);
    if (!cleanHost) continue;
    const key = `${cleanHost.toLowerCase()}:${t.port}`;
    if (!targetMap.has(key)) {
      targetMap.set(key, { host: cleanHost, port: t.port });
    }
  }

  const probeResults = await runWithConcurrency(
    Array.from(targetMap.values()),
    64,
    (target) => probeHealthHttp(target.host, target.port, 650)
  );

  const byNode = new Map<string, LanDiscoveredHost>();
  for (const res of probeResults) {
    if (!res) continue;
    const dedupKey = `${res.nodeId.toLowerCase()}:${res.port}`;
    const existing = byNode.get(dedupKey);
    if (!existing) {
      byNode.set(dedupKey, res);
    } else if (isPrivateLanIpv4(existing.host) && !isPrivateLanIpv4(res.host)) {
      byNode.set(dedupKey, { ...res, ip: existing.ip });
    }
  }

  // Prefer bare hostname (without .local) when resolvable & reachable, otherwise keep reachable IP
  const finalList = await Promise.all(
    Array.from(byNode.values()).map(async (entry) => {
      if (isPrivateLanIpv4(entry.host) && entry.hostname && !isPrivateLanIpv4(entry.hostname)) {
        const bareReachable = await canResolveAndReach(entry.hostname, entry.port);
        if (bareReachable) {
          return { ...entry, host: entry.hostname };
        }
      }
      return entry;
    })
  );

  return finalList;
}
