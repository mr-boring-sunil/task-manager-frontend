/**
 * Scheduled Script Runs & Custom Scheduling Types
 * Matches backend /api/v1/runs/* and /api/v1/stream/runs payloads
 */

export type RunPolicyId = 'linux-default' | 'fifo' | 'sjf' | 'rr' | 'idle';

export type RunState = 'Starting' | 'Running' | 'Completed' | 'Failed' | 'Stopped';

export interface RunPolicyInfo {
  id: RunPolicyId;
  label: string;
  origin: 'kernel' | 'project-built';
  originLabel: string;
  description: string;
  available: boolean;
  unavailableReason: string | null;
}

export interface RegisteredExecutable {
  id: string;
  label: string;
  path: string;
  supportsWorkingDirectory: boolean;
  supportsEnv: boolean;
}

export interface SchedulerReadiness {
  launchAvailable?: boolean;
  launchUnavailableReason?: string | null;
  schedExtAvailable: boolean;
  schedExtAttached: boolean;
  tracepointsAvailable: boolean;
  btfAvailable: boolean;
  cgroupV2Available: boolean;
  supervisorConnected?: boolean;
  kernelVersion: string;
  arch: string;
  reason: string | null;
  defaultPolicy: RunPolicyId;
  executables?: RegisteredExecutable[];
  policies: RunPolicyInfo[];
}

export interface RunSummary {
  outputPublicationEmpty?: boolean;
  outputPublicationError?: string | null;
  policy: RunPolicyId;
  policyOrigin: 'kernel' | 'project-built';
  kernelVersion: string;
  elapsedMs: number;
  cpuTimeMs: number;
  runnableWaitMs: number;
  dispatches: number;
  migrations: number;
  wakeups: number;
  droppedEvents: number;
  lastEstBurstMs?: number | null;
  telemetryAvailable: boolean;
  telemetryMode: 'sched_ext_ringbuf' | 'kernel_tracepoints' | 'counters_only';
  telemetryUnavailableReason?: string | null;
}

export interface RunTimelineEvent {
  tsNs: number;
  pid: number;
  cpu: number;
  prevCpu: number;
  type: string;
  detail: string | null;
}

export interface RunArtifact {
  id: string;
  runId: string;
  filename: string;
  filePath: string;
  sizeBytes: number;
  btSent: boolean;
  sentToMac: string | null;
  sentToName: string | null;
  sentAt: string | null;
  deletedAt: string | null;
  createdAt: string;
  deletable: boolean;
}

export interface ScriptRun {
  id: string;
  ownerId?: string | null;
  ownerUsername: string;
  targetType?: 'script' | 'executable';
  executableId?: string | null;
  transferId?: string | null;
  sourceFilename: string;
  sourcePath: string;
  stagedPath: string;
  outputDir: string;
  workingDirectory?: string | null;
  env?: Record<string, string>;
  cgroupPath?: string | null;
  interpreter: string;
  arguments: string[];
  policy: RunPolicyId;
  policyOrigin: 'kernel' | 'project-built';
  pid: number | null;
  state: RunState;
  activityStatus?: string | null;
  stopRequested?: boolean;
  exitCode: number | null;
  exitSignal: string | null;
  failureReason: string | null;
  kernelVersion: string | null;
  summary: RunSummary | null;
  createdAt: string;
  startedAt: string | null;
  endedAt: string | null;
  updatedAt: string;
}

export interface ScriptRunDetails extends ScriptRun {
  resultsDirectory?: string | null;
  timeline: RunTimelineEvent[];
  artifacts: RunArtifact[];
}

export interface CreateRunPayload {
  executableId?: string;
  filePath?: string;
  arguments?: string[];
  policy?: RunPolicyId;
  transferId?: string | null;
  workingDirectory?: string;
  env?: Record<string, string>;
}
