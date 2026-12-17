import { apiClient } from './apiClient';
import {
  CreateRunPayload,
  RunArtifact,
  SchedulerReadiness,
  ScriptRun,
  ScriptRunDetails,
} from '../types/runs';

export const runService = {
  async getSchedulerStatus(): Promise<SchedulerReadiness> {
    const res = await apiClient.get<SchedulerReadiness>('/api/v1/runs/scheduler-status');
    return res.data;
  },

  async createRun(payload: CreateRunPayload): Promise<ScriptRun> {
    const res = await apiClient.post<ScriptRun>('/api/v1/runs', payload);
    return res.data;
  },

  async listRuns(limit = 100): Promise<ScriptRun[]> {
    const res = await apiClient.get<{ runs: ScriptRun[]; count: number }>('/api/v1/runs', { limit });
    return res.data?.runs ?? [];
  },

  async listActiveRuns(): Promise<ScriptRun[]> {
    const res = await apiClient.get<{ runs: ScriptRun[] }>('/api/v1/runs', { active: 'true' });
    return res.data.runs;
  },

  async listHistory(state?: string, cursor?: string) {
    const query = { ...(state ? { state } : {}), ...(cursor ? { cursor } : {}) };
    const res = await apiClient.get<{ runs: ScriptRun[]; nextCursor: string | null }>('/api/v1/runs/history', query);
    return res.data;
  },

  async getRunDetails(runId: string): Promise<ScriptRunDetails> {
    const res = await apiClient.get<ScriptRunDetails>(`/api/v1/runs/${encodeURIComponent(runId)}`);
    return res.data;
  },

  async stopRun(runId: string): Promise<ScriptRun> {
    const res = await apiClient.post<ScriptRun>(`/api/v1/runs/${encodeURIComponent(runId)}/stop`);
    return res.data;
  },

  async listArtifacts(runId: string): Promise<RunArtifact[]> {
    const res = await apiClient.get<{ artifacts: RunArtifact[]; count: number }>(
      `/api/v1/runs/${encodeURIComponent(runId)}/artifacts`
    );
    return res.data?.artifacts ?? [];
  },

  async sendArtifactViaBluetooth(
    runId: string,
    filename: string,
    mac: string
  ): Promise<{ success: boolean; mac: string; fileName?: string; error?: string; artifact?: RunArtifact }> {
    const res = await apiClient.request<{
      success: boolean;
      mac: string;
      fileName?: string;
      error?: string;
      artifact?: RunArtifact;
    }>(
      `/api/v1/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(filename)}/send`,
      {
        method: 'POST',
        body: JSON.stringify({ mac }),
      },
      65000
    );
    return res.data;
  },

  async deleteArtifact(runId: string, filename: string): Promise<{ deleted: boolean }> {
    const res = await apiClient.delete<{ deleted: boolean }>(
      `/api/v1/runs/${encodeURIComponent(runId)}/artifacts/${encodeURIComponent(filename)}`
    );
    return res.data;
  },
};
