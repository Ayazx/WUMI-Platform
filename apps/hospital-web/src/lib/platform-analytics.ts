export type PlatformAnalytics = {
  windowDays: number;
  timezone: string;
  organizations: {
    total: number;
    verified: number;
    pending: number;
    rejected: number;
    suspended: number;
  };
  facilitiesByType: Array<{ type: string; total: number; active: number }>;
  networkDailyActivity: Array<{
    date: string;
    encounters: number;
    labs: number;
    dispenses: number;
    rails_gmv: number;
  }>;
  networkTotals: {
    encounters: number;
    lab_reports: number;
    dispenses: number;
  };
  railsGmvTotal: number;
  railsFeeTotal: number;
  totalSettlementBatches: number;
  openIncidents: number;
  unreviewedBreakGlass: number;
};

export function asRecord(value: unknown): Record<string, unknown> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  return value as Record<string, unknown>;
}

export function readNumber(...candidates: unknown[]): number {
  for (const candidate of candidates) {
    if (typeof candidate === "number" && Number.isFinite(candidate)) {
      return candidate;
    }
    if (typeof candidate === "string" && candidate.trim().length > 0) {
      const parsed = Number(candidate);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

export function readNullableNumber(candidate: unknown): number | null {
  if (typeof candidate === "number" && Number.isFinite(candidate)) return candidate;
  if (typeof candidate === "string" && candidate.trim().length > 0) {
    const parsed = Number(candidate);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function readString(candidate: unknown, fallback = ""): string {
  return typeof candidate === "string" && candidate.trim().length > 0
    ? candidate.trim()
    : fallback;
}

export function parsePlatformAnalytics(payload: unknown): PlatformAnalytics | null {
  const root = asRecord(payload);
  if (!root || !Array.isArray(root.network_daily_activity)) return null;
  const orgs = asRecord(root.organizations);
  const totals = asRecord(root.network_totals);
  if (!orgs || !totals || [orgs.total, orgs.verified, orgs.pending,
    totals.encounters, totals.lab_reports, totals.dispenses, root.unreviewed_break_glass,
    root.open_incidents, root.rails_gmv_total, root.rails_fee_total, root.total_settlement_batches,
  ].some((value) => readNullableNumber(value) === null)) return null;


  const facilitiesByType = Array.isArray(root.facilities_by_type)
    ? root.facilities_by_type
        .map((item) => {
          const row = asRecord(item);
          if (!row) return null;
          return {
            type: readString(row.type, "clinic"),
            total: Math.max(0, readNumber(row.total)),
            active: Math.max(0, readNumber(row.active)),
          };
        })
        .filter(
          (x): x is { type: string; total: number; active: number } => x !== null,
        )
    : [];

  const networkDailyActivity = Array.isArray(root.network_daily_activity)
    ? root.network_daily_activity
        .map((item) => {
          const row = asRecord(item);
          if (!row) return null;
          const date = readString(row.date);
          if (!date || [row.encounters, row.labs, row.dispenses, row.rails_gmv].some((value) => readNullableNumber(value) === null)) return null;
          return {
            date,
            encounters: Math.max(0, readNumber(row.encounters)),
            labs: Math.max(0, readNumber(row.labs)),
            dispenses: Math.max(0, readNumber(row.dispenses)),
            rails_gmv: Math.max(0, readNumber(row.rails_gmv)),
          };
        })
        .filter(
          (
            x,
          ): x is {
            date: string;
            encounters: number;
            labs: number;
            dispenses: number;
            rails_gmv: number;
          } => x !== null,
        )
    : [];

  return {
    windowDays: readNumber(root.window_days) || 30,
    timezone: readString(root.timezone, "Asia/Karachi"),
    organizations: {
      total: Math.max(0, readNumber(orgs.total)),
      verified: Math.max(0, readNumber(orgs.verified)),
      pending: Math.max(0, readNumber(orgs.pending)),
      rejected: Math.max(0, readNumber(orgs.rejected)),
      suspended: Math.max(0, readNumber(orgs.suspended)),
    },
    facilitiesByType,
    networkDailyActivity,
    networkTotals: {
      encounters: Math.max(0, readNumber(totals.encounters)),
      lab_reports: Math.max(0, readNumber(totals.lab_reports)),
      dispenses: Math.max(0, readNumber(totals.dispenses)),
    },
    railsGmvTotal: Math.max(0, readNumber(root.rails_gmv_total)),
    railsFeeTotal: Math.max(0, readNumber(root.rails_fee_total)),
    totalSettlementBatches: Math.max(0, readNumber(root.total_settlement_batches)),
    openIncidents: Math.max(0, readNumber(root.open_incidents)),
    unreviewedBreakGlass: Math.max(0, readNumber(root.unreviewed_break_glass)),
  };
}

export function shortDateLabel(isoDate: string): string {
  const parts = isoDate.slice(0, 10).split("-");
  if (parts.length === 3) return `${parts[1]}/${parts[2]}`;
  return isoDate.slice(0, 5);
}
