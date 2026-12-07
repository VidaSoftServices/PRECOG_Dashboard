/** Centralized query-key factory so invalidation after mutations can't typo a key out of sync with its query. */
export const queryKeys = {
  userDetails: ['userDetails'] as const,
  company: ['company'] as const,
  servers: ['servers'] as const,
  companyMembers: ['company', 'members'] as const,
  readers: ['company', 'readers'] as const,
  companyInvitations: ['company', 'invitations'] as const,
  readerGrants: (userId: number) => ['company', 'readers', userId, 'devices'] as const,
  readerEffectiveAccess: (userId: number) => ['company', 'readers', userId, 'effectiveAccess'] as const,

  // The platform administrator's (VSSSysAdmin) views: Companies, the people of one, its pending invitations.
  platformCompanies: ['platform', 'companies'] as const,
  platformMembers: (companyId: number) => ['platform', 'companies', companyId, 'members'] as const,
  platformInvitations: (companyId: number) => ['platform', 'companies', companyId, 'invitations'] as const,
  platformServers: ['platform', 'servers'] as const,
  /** The takeover of the master role: counter, settings and what this server knows of its pair. */
  installation: ['platform', 'installation'] as const,
  replicaStatus: (serverId: number) => ['replicaStatus', serverId] as const,
  /** Every list of People across Companies (the prefix of platformUsers). */
  platformUsersAll: ['platform', 'users'] as const,
  platformUsers: (filters: object) => ['platform', 'users', filters] as const,

  sensorMetadata: ['sensorMetadata'] as const,
  sensorTypes: ['sensorTypes'] as const,
  // Admin-only logs; the filters are part of the key, so each filter set has its own paged list.
  auditLog: (filters: object) => ['logs', 'audit', filters] as const,
  systemLog: (filters: object) => ['logs', 'system', filters] as const,
  macAddresses: ['macAddresses'] as const,
  macAddressList: (status?: string) => ['macAddresses', status ?? 'all'] as const,

  devices: ['devices'] as const,
  device: (deviceId: number) => ['devices', deviceId] as const,
  devicePrincipal: (deviceId: number) => ['devices', deviceId, 'principal'] as const,

  sensors: (deviceId: number) => ['devices', deviceId, 'sensors'] as const,
  sensor: (deviceId: number, sensorId: number) => ['devices', deviceId, 'sensors', sensorId] as const,
  recalculation: (deviceId: number) => ['devices', deviceId, 'recalculation'] as const,
  maintenances: (deviceId: number) => ['devices', deviceId, 'maintenances'] as const,
  firmware: (deviceId: number) => ['devices', deviceId, 'firmware'] as const,
  deviceDebug: (deviceId: number) => ['devices', deviceId, 'debug'] as const,
  calculatedUpTo: (deviceId: number) => ['devices', deviceId, 'calculatedUpTo'] as const,

  aggregationPolicies: (deviceId: number, sensorId: number) =>
    ['devices', deviceId, 'sensors', sensorId, 'policies'] as const,
  aggregationPolicy: (deviceId: number, sensorId: number, policyId: number) =>
    ['devices', deviceId, 'sensors', sensorId, 'policies', policyId] as const,

  deviceSetpoints: (deviceId: number) => ['devices', deviceId, 'setpoints'] as const,
  deviceAggregationPolicies: (deviceId: number) => ['devices', deviceId, 'aggregation-policies'] as const,
  sensorDescriptions: (deviceId: number, sensorId: number) => ['devices', deviceId, 'sensors', sensorId, 'descriptions'] as const,
  deviceDescriptions: (deviceId: number) => ['devices', deviceId, 'descriptions'] as const,
  setpoints: (deviceId: number, sensorId: number) => ['devices', deviceId, 'sensors', sensorId, 'setpoints'] as const,
  effectiveSetpoint: (deviceId: number, sensorId: number, at?: string) =>
    ['devices', deviceId, 'sensors', sensorId, 'setpoints', 'effective', at ?? 'now'] as const,

  // No `endDate` in this key, deliberately - `useTelemetryTrailingPeriods`
  // always means "ending now", and including a fresh timestamp in the key
  // on every fetch would make the cache entry a moving target instead of
  // one stable, subscribable slot per Sensor (see telemetry.ts's own doc
  // comment on `fetchTelemetryTrailingPeriods`, and CLAUDE.md's "Live
  // Monitoring" section for why this mattered as a real bug, not just tidiness).
  telemetryTrailing: (family: string, deviceId: number, sensorId: number, periods: number) =>
    ['telemetry', family, 'trailing', deviceId, sensorId, periods] as const,

  // The enlarged Live Monitoring chart's own read of ONE Sensor WITH its control limits (the batched card read has none: the API calculates the limits
  // from up to 9,999 earlier readings per Sensor, which it does not do for 50 Sensors every few seconds).
  telemetryTrailingLimits: (family: string, deviceId: number, sensorId: number, periods: number) =>
    ['telemetry', family, 'trailing-limits', deviceId, sensorId, periods] as const,
  telemetryPeriodRange: (family: string, deviceId: number, sensorId: number, from: number, to: number) =>
    ['telemetry', family, 'periodRange', deviceId, sensorId, from, to] as const,
  telemetryDateRange: (family: string, deviceId: number, sensorId: number, start: string, end: string) =>
    ['telemetry', family, 'dateRange', deviceId, sensorId, start, end] as const,
  telemetryLastPeriod: (family: string, deviceId: number, sensorId: number) =>
    ['telemetry', family, 'lastPeriod', deviceId, sensorId] as const,

  issues: (deviceId?: number, includeMembers?: boolean) => ['issues', deviceId ?? 'all', !!includeMembers] as const,
  issue: (issueId: number) => ['issues', 'detail', issueId] as const,
  issueGroup: (issueId: number) => ['issues', 'detail', issueId, 'group'] as const,
  issueCategorySuggestion: (issueId: number) => ['issues', 'detail', issueId, 'categorySuggestion'] as const,

  issueCategories: (includeRetired?: boolean) => ['issueCategories', !!includeRetired] as const,

  knowledgeShares: (sourceDeviceId?: number, targetDeviceId?: number) =>
    ['knowledgeSharing', sourceDeviceId ?? 'any', targetDeviceId ?? 'any'] as const,
  knowledgeCompatibility: (sourceDeviceId: number, targetDeviceId: number) =>
    ['knowledgeSharing', 'compatibility', sourceDeviceId, targetDeviceId] as const,

  trainingRequests: (deviceId: number) => ['training', deviceId] as const,
  trainingRequest: (requestId: number) => ['training', 'detail', requestId] as const,

  modelQuery: (deviceId: number, referenceTime?: string) => ['modelQuery', deviceId, referenceTime ?? 'now'] as const,

  ollamaJob: (jobId: number) => ['ollama', jobId] as const,

  locations: ['locations'] as const,
  deviceGroups: ['deviceGroups'] as const,
  deviceClasses: ['deviceClasses'] as const,

  health: ['health'] as const,
};
