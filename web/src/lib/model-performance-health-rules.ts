export type PerformanceJob = {
  snapshot_date: string;
  status: "running" | "succeeded" | "failed";
};

export function expectedPerformanceDate(now: Date): string {
  return new Date(now.getTime() - 24.5 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function performanceJobHealthy(job: PerformanceJob | null, now: Date): boolean {
  return job !== null && job.status === "succeeded" && job.snapshot_date >= expectedPerformanceDate(now);
}
