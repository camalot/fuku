# Telnet / BBS / MUD bridge

**Status:** Implemented, with operational follow-up

`telnet <id>` and the host shortcut commands attach an 80x24 terminal to an
allowlisted remote server through the API. Input is character-at-a-time; Ctrl+C
is sent to the remote program and **Ctrl+]** disconnects locally.

The bridge accepts only exact host/port pairs in `shared/src/remote-hosts.ts`.
Add entries there to extend the allowlist. Each entry can select UTF-8 (default)
or CP437; the Mystic entry uses CP437. The browser decodes text after the API
removes Telnet negotiation, so split UTF-8 characters are preserved.

The API issues a 30-second, single-use WebSocket ticket, bound to the client's
IP. WebSocket origins must match the request host. DNS results are checked for
public addresses before connecting, and the checked address is used directly.
The relay supports BINARY, ECHO, SGA, TTYPE (`xterm`), and NAWS (80x24), rejects
unsupported options, and limits sessions to one per client IP and 100 total.
Connection creation is limited to five per IP and 300 globally per minute.
Connections have a 15-second connect timeout, five-minute idle timeout,
30-minute maximum lifetime, per-direction byte-rate limits, and bounded buffers.

Deploy the frontend and API on the same origin and forward WebSocket upgrades.
When using a reverse proxy, configure trusted client IP handling carefully:
without trusted proxy configuration, visitors may share the proxy's IP and
therefore its single-session limit. Never trust arbitrary forwarded-IP headers.
Limits are per API process; use a shared gateway rate limit when running multiple
instances. The development proxy forwards upgrades.

Telnet is **unencrypted** between the API and the remote server. Do not send
passwords or sensitive data. HTTPS protects only the browser-to-API leg.

## Remaining work

- Confirm the current hosts and ports with their operators. The Mystic port is
  still a placeholder; an allowlist entry is not a guarantee of availability or
  permission to relay traffic.
- Review operational rate limits and permission with the third-party hosts.
- Add SSH/TLS variants if required.
- Telnet local-echo behavior and uncommon negotiation options may differ across
  servers; test additional BBS and MUD software before claiming broad coverage.
