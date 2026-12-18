export type PerformanceStatus = "available" | "waiting" | "maturing" | "delayed" | "unavailable";

type SystemJob = {
  snapshot_date: string;
  status: "running" | "succeeded" | "failed";
  evaluations_updated: number | null;
  system_results: { metal: string; status: string }[];
};

export function systemPerformanceDelayed(job: SystemJob | null, commodity: string, expectedDate: string): boolean {
  if (!job || job.snapshot_date < expectedDate) return true;
  if (job.status === "running") return job.snapshot_date <= expectedDate;
  if (job.status === "succeeded") return false;
  return job.evaluations_updated === null ||
    job.system_results.find((item) => item.metal === commodity)?.status !== "ok";
}

export function performanceStatus(
  total: number,
  firstSnapshot: string | null,
  lastSnapshot: string | null,
  horizonDays: number,
  today: string,
): PerformanceStatus {
  if (!firstSnapshot || !lastSnapshot) return "waiting";
  const ageDays = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${lastSnapshot}T00:00:00Z`)) / 86400000;
  if (ageDays > 2) return "delayed";
  if (total > 0) return "available";
  const firstAge = (Date.parse(`${today}T00:00:00Z`) - Date.parse(`${firstSnapshot}T00:00:00Z`)) / 86400000;
  return firstAge <= horizonDays + 3 ? "maturing" : "delayed";
}
