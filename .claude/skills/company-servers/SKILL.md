---
name: company-servers
description: The installation's server registry in the Dashboard: the platform administrator's Servers page (/platform/servers: add by IP address or DNS name / edit / delete a server, its role Master / Data server / Standby, the Companies it serves with their Device id ranges, the server's key shown once as .env lines, the connection test), the read-only Servers tab of a Company, the Server selector and name on the Device page, the form checks and the Hungarian texts of the API's refusals, the replication section, the takeover of the master role (TakeoverSection: takeover counter, automatic takeover switch and time limit, the pair's state, Hand over; the address between servers), and the routing of a Device's requests to its own server (deviceRouting.ts, the routing middleware, loadCompanyDevices, DeviceRoutingGate). Use when working on, asking about or changing servers, PlatformServersPage, ServersTab, ReplicationSection, useServers, usePlatformServers, serverForm.ts, the server key, the connection test, the Device's server or routing between servers.
---

# The installation's servers: registry, roles, Companies, key and connection test (Dashboard)

1. Before answering or changing anything, read the complete description of this feature:
   - c:\VS\PRECOG_Dashboard\docs\features\company-servers.md (this feature, Dashboard)
   - c:\VS\PRECOG_API\docs\features\company-servers.md (the API side: registry, roles, Companies and ranges, the server's key, the connection test, Device id allocation, replication)
   Also respect the general rules in `CLAUDE.md` and `AGENTS.md`.
2. Any change to the feature updates its doc file in BOTH repositories; every new user-visible text is written in English and Hungarian (`t()`, `src/lib/translations.servers.ts`).
3. `src/api/schema.generated.ts` is regenerated, never hand-edited. Tests use invented names, addresses and keys and a mocked API.
4. A server's key is shown once and never kept: not in the query cache, a store, the URL or a log. Since round 2 (2026-12-07) the API makes the tokens with the server's key and accepts no Device while the list has no master: a change of the Master role on this page acts on the live Devices within seconds.
