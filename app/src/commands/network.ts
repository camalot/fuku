import { findRemoteHost, REMOTE_HOSTS, type RemoteHost } from '@fuku/shared';
import { ApiError } from '../api/client';
import type { Command, CommandContext } from '../terminal/types';
import { reportApiError } from './util';

export const motd: Command = {
  name: 'motd',
  summary: 'Show the message of the day (fetched from the API)',
  category: 'system',
  install: '/usr/bin',
  async run({ io, api }) {
    try {
      const { motd: text } = await api.motd();
      io.write(text.endsWith('\n') ? text : `${text}\n`);
      return 0;
    } catch (err) {
      return reportApiError(io, 'motd', err);
    }
  },
};

export const status: Command = {
  name: 'status',
  summary: 'Check the health of the fuku API',
  category: 'system',
  install: '/usr/bin',
  async run({ io, api }) {
    try {
      const health = await api.health();
      io.writeln(
        `${health.service} ${health.version}: ${health.status} (up ${health.uptimeSeconds}s)`,
      );
      return 0;
    } catch (err) {
      return reportApiError(io, 'status', err);
    }
  },
};

/**
 * Ask the API to open a bridge to a remote host.
 * STUB: the API answers 501 until the bridge exists (docs/deferred/telnet-bridge.md).
 * When it is built, replace the body of this function with a terminal-attached session.
 */
export async function connectTelnet(ctx: CommandContext, host: RemoteHost): Promise<number> {
  const { io, api } = ctx;
  io.writeln(`Trying ${host.host}:${host.port}...`);
  try {
    await api.telnetConnect({ host: host.host, port: host.port });
    io.writeln('Connected.');
    return 0;
  } catch (err) {
    if (err instanceof ApiError && err.status === 501) {
      io.writeln('The telnet bridge is not implemented yet (stub).', 'dim');
      if (err.body?.doc) io.writeln(`See ${err.body.doc}`, 'dim');
      return 1;
    }
    if (err instanceof ApiError && err.status === 403) {
      io.error(`telnet: ${host.host}:${host.port} is not on the allowlist`);
      return 1;
    }
    return reportApiError(io, 'telnet', err);
  }
}

export const telnet: Command = {
  name: 'telnet',
  summary: 'Connect to a remote BBS, MUD or telnet host',
  usage: 'telnet [id|host] [port]',
  category: 'network',
  install: '/usr/bin',
  async run(ctx) {
    const { args, io, api } = ctx;
    const [target, portArg] = args;

    if (!target) {
      try {
        const { hosts } = await api.telnetHosts();
        io.writeln('Known hosts:', 'bright');
        const width = Math.max(...hosts.map((h) => h.id.length));
        for (const h of hosts) {
          io.writeln(
            `  ${h.id.padEnd(width)}  ${`${h.host}:${h.port}`.padEnd(26)} [${h.kind}] ${h.description}`,
          );
        }
        io.writeln();
        io.writeln('Connect with: telnet <id>', 'dim');
        return 0;
      } catch (err) {
        return reportApiError(io, 'telnet', err);
      }
    }

    const port = portArg === undefined ? undefined : Number(portArg);
    if (port !== undefined && (!Number.isInteger(port) || port < 1 || port > 65535)) {
      io.error(`telnet: invalid port: ${portArg}`);
      return 2;
    }
    const known = findRemoteHost(target);
    const host: RemoteHost = known
      ? { ...known, port: port ?? known.port }
      : {
          id: target,
          name: target,
          host: target,
          port: port ?? 23,
          kind: 'telnet',
          description: '',
        };
    return connectTelnet(ctx, host);
  },
};

/**
 * A shortcut command that just launches a telnet connection, e.g. `telehack`.
 * To add one, add the host to REMOTE_HOSTS in @fuku/shared - it is picked up below.
 */
export function createTelnetWrapper(host: RemoteHost): Command {
  return {
    name: host.id,
    summary: `Connect to ${host.name} (${host.host}:${host.port})`,
    category: 'games',
    install: '/usr/games',
    run: (ctx) => connectTelnet(ctx, host),
  };
}

export const telnetWrappers: Command[] = REMOTE_HOSTS.map(createTelnetWrapper);
