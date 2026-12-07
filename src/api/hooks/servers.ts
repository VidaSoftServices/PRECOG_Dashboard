import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient, unwrap } from '@/api/client';
import { queryKeys } from '@/api/queryKeys';
import type { components } from '@/api/schema.generated';
import { serverBaseUrl } from '@/api/deviceRouting';
import { POLL_INTERVALS_MS } from '@/lib/pollIntervals';

/** A server as a Company's own people see it: one that serves their Company, with that Company's Device id range on it. */
export type ServerDto = components['schemas']['ServerDto'];
/** A server of the installation as the platform administrator manages it: with its role, the Companies it serves and its key's state. */
export type PlatformServerDto = components['schemas']['PlatformServerDto'];
export type ServerCompanyDto = components['schemas']['ServerCompanyDto'];
export type SaveServerRequest = components['schemas']['SaveServerRequest'];
export type ServerTestResultDto = components['schemas']['ServerTestResultDto'];
export type ReplicationStatusDto = components['schemas']['ReplicationStatusDto'];
/** The takeover of the master role as the answering server sees it: counter, settings, its own state and the other server(s) of its pair. */
export type InstallationDto = components['schemas']['InstallationDto'];
export type FailoverPeerDto = components['schemas']['FailoverPeerDto'];

/** The PRECOG servers that serve the caller's Company (Admins and Readers may read; only the platform administrator changes the registry). */
export function useServers() {
  return useQuery({
    queryKey: queryKeys.servers,
    queryFn: async ({ signal }) => unwrap(await apiClient.GET('/api/Servers', { signal })),
  });
}

/** Every server of the installation, for the platform administrator (VSSSysAdmin) who alone manages the registry. */
export function usePlatformServers() {
  return useQuery({
    queryKey: queryKeys.platformServers,
    queryFn: async ({ signal }) => unwrap(await apiClient.GET('/api/Platform/Servers', { signal })),
  });
}

/** After a registry change: the platform list, a Company's own (read) list and the Device lists (they show the server's name). */
function useRefreshServers() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.platformServers });
    queryClient.invalidateQueries({ queryKey: queryKeys.servers });
    queryClient.invalidateQueries({ queryKey: queryKeys.devices });
  };
}

export function useCreatePlatformServer() {
  const refresh = useRefreshServers();
  return useMutation({
    mutationFn: async (body: SaveServerRequest) => unwrap(await apiClient.POST('/api/Platform/Servers', { body })),
    onSuccess: refresh,
  });
}

export function useUpdatePlatformServer() {
  const refresh = useRefreshServers();
  return useMutation({
    mutationFn: async ({ serverId, body }: { serverId: number; body: SaveServerRequest }) =>
      unwrap(await apiClient.PUT('/api/Platform/Servers/{serverId}', { params: { path: { serverId } }, body })),
    onSuccess: refresh,
  });
}

export function useDeletePlatformServer() {
  const refresh = useRefreshServers();
  return useMutation({
    mutationFn: async (serverId: number) => unwrap(await apiClient.DELETE('/api/Platform/Servers/{serverId}', { params: { path: { serverId } } })),
    onSuccess: refresh,
  });
}

/** The server serves the Company, with this Device id range of that Company (both ends or neither): adds the Company or replaces its range. */
export function useSaveServerCompany() {
  const refresh = useRefreshServers();
  return useMutation({
    mutationFn: async (vars: { serverId: number; companyId: number; deviceIdFrom: number | null; deviceIdTo: number | null }) =>
      unwrap(
        await apiClient.PUT('/api/Platform/Servers/{serverId}/Companies/{companyId}', {
          params: { path: { serverId: vars.serverId, companyId: vars.companyId } },
          body: { deviceIdFrom: vars.deviceIdFrom, deviceIdTo: vars.deviceIdTo },
        }),
      ),
    onSuccess: refresh,
  });
}

/** The server no longer serves the Company (refused while Devices of the Company are on it). */
export function useRemoveServerCompany() {
  const refresh = useRefreshServers();
  return useMutation({
    mutationFn: async (vars: { serverId: number; companyId: number }) =>
      unwrap(await apiClient.DELETE('/api/Platform/Servers/{serverId}/Companies/{companyId}', { params: { path: vars } })),
    onSuccess: refresh,
  });
}

/** Says which server a Device lives on (null takes it off every server). */
export function useAssignDeviceServer(deviceId: number) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (serverId: number | null) =>
      unwrap(await apiClient.PUT('/api/Devices/{deviceId}/Server', { params: { path: { deviceId } }, body: { serverId } })),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.device(deviceId), updated);
      queryClient.invalidateQueries({ queryKey: queryKeys.devices });
      queryClient.invalidateQueries({ queryKey: queryKeys.servers });
    },
  });
}

/**
 * Creates (or replaces) the key of a server. The key comes back ONCE in the result: the caller shows it and drops it - it is never put in the query cache
 * (`gcTime: 0`, and the caller calls `reset()` when its dialog closes).
 */
export function useCreateServerKey() {
  const refresh = useRefreshServers();
  return useMutation({
    mutationFn: async (serverId: number) => unwrap(await apiClient.POST('/api/Platform/Servers/{serverId}/Key', { params: { path: { serverId } } })),
    gcTime: 0,
    onSuccess: refresh,
  });
}

/** Removes the key of a server: it can no longer prove which entry it is, and a replica can no longer pull (it keeps working from the last state it received). */
export function useRevokeServerKey() {
  const refresh = useRefreshServers();
  return useMutation({
    mutationFn: async (serverId: number) => unwrap(await apiClient.DELETE('/api/Platform/Servers/{serverId}/Key', { params: { path: { serverId } } })),
    onSuccess: refresh,
  });
}

/**
 * The connection test: the API calls the server's address and says whether a PRECOG API answers there, as which registry entry, and whether its .env holds the key
 * issued for the entry. A server that cannot be reached is a normal answer (`reachable: false` with the reason), not an error.
 */
export function useTestServer() {
  return useMutation({
    mutationFn: async (serverId: number) => unwrap(await apiClient.POST('/api/Platform/Servers/{serverId}/Test', { params: { path: { serverId } } })),
  });
}

/** The address a server's own API answers on (the same one the Device routing uses). */
export const baseUrlOfServer = (server: ServerDto) => serverBaseUrl({ address: server.address ?? '', port: server.port, useTls: server.useTls ?? true });

/** What the replica itself says about its replication (asked of the replica directly, with the same token). Only when `enabled`: it is a call to ANOTHER server. */
export function useReplicaStatus(server: ServerDto, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.replicaStatus(server.id ?? 0),
    enabled,
    retry: false,
    queryFn: async ({ signal }) => unwrap(await apiClient.GET('/api/Replication/Status', { baseUrl: baseUrlOfServer(server), signal })),
  });
}

/** Makes the replica pull from the master right now and apply it (even when nothing changed). The answer is its new state. */
export function useSyncReplicaNow(server: ServerDto) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await apiClient.POST('/api/Replication/SyncNow', { baseUrl: baseUrlOfServer(server) })),
    onSuccess: (status) => {
      queryClient.setQueryData(queryKeys.replicaStatus(server.id ?? 0), status);
    },
  });
}

/** The takeover of the master role (S13). Asked only while `enabled` (an installation with a standby), then re-read every 15 seconds: the pair's state changes by itself. */
export function useInstallation(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.installation,
    enabled,
    refetchInterval: POLL_INTERVALS_MS.installation,
    queryFn: async ({ signal }) => unwrap(await apiClient.GET('/api/Platform/Installation', { signal })),
  });
}

/** The automatic takeover's switch and its time limit (15 to 3600 seconds). */
export function useUpdateInstallation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { autoFailover: boolean; failoverAfterSeconds: number }) => unwrap(await apiClient.PUT('/api/Platform/Installation', { body })),
    onSuccess: (updated) => queryClient.setQueryData(queryKeys.installation, updated),
  });
}

/**
 * The master hands its role over to its standby: the master stops accepting Devices, the standby makes its database writable and becomes the master. When the standby
 * cannot be reached or refuses, the master stays the master (the API's answer says so). Afterwards the registry has changed: the server lists are read again.
 */
export function useHandOverMaster() {
  const queryClient = useQueryClient();
  const refresh = useRefreshServers();
  return useMutation({
    mutationFn: async (serverId: number) => unwrap(await apiClient.POST('/api/Platform/Servers/{serverId}/HandOver', { params: { path: { serverId } } })),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.installation, updated);
      refresh();
    },
  });
}
