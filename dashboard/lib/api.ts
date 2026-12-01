import type { ScanHistoryItem, ScanResult, TelemetrySummary } from '@accesslayer/shared';

export const API_BASE =
  process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3001';

export async function startScan(url: string): Promise<ScanResult> {
  const res = await fetch(`${API_BASE}/api/scan`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || `Scan failed (${res.status})`);
  }
  return data as ScanResult;
}

export async function fetchScan(scanId: string): Promise<ScanResult> {
  const res = await fetch(`${API_BASE}/api/scans/${encodeURIComponent(scanId)}`, {
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error('Scan not found');
  }
  return (await res.json()) as ScanResult;
}

export async function fetchScanHistory(): Promise<ScanHistoryItem[]> {
  const res = await fetch(`${API_BASE}/api/scans`, { cache: 'no-store' });
  if (!res.ok) return [];
  const data = (await res.json()) as { scans?: ScanHistoryItem[] };
  return data.scans || [];
}

export async function fetchTelemetry(): Promise<TelemetrySummary | null> {
  try {
    const res = await fetch(`${API_BASE}/api/telemetry`, { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as TelemetrySummary;
  } catch {
    return null;
  }
}

export function getReportDownloadUrl(scanId: string): string {
  return `${API_BASE}/api/report/${encodeURIComponent(scanId)}`;
}
