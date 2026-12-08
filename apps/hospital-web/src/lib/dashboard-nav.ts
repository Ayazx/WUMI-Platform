import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * ADR-0016 §5/§6 — one registry, one fixed 15-key capability shape.
 * `billing` also covers /billing/[id] and the nav-free printable receipt; `lab`
 * covers /lab/[orderId]; `patients` and `visits` cover their [id] sub-routes.
 * `patients` and `visits` have no index route, so they carry no nav link.
 */
export const CAPABILITY_KEYS = [
  "overview",
  "reception",
  "queue",
  "schedule",
  "worklist",
  "patients",
  "visits",
  "billing",
  "rails",
  "lab",
  "pharmacy",
  "merge",
  "operations",
  "sessions",
  "outbox",
  "dental",
] as const;

export type CapabilityKey = (typeof CAPABILITY_KEYS)[number];
export type Capabilities = Record<CapabilityKey, boolean>;
export type NavLinkKey = CapabilityKey | "analytics";

export type NavLink = { key: NavLinkKey; href: string; label: string };

/**
 * Capabilities that authorize viewing the role-adaptive Analytics Hub (`/dashboard`).
 * Any active facility desk capability unlocks the nav shortcut; `/dashboard` itself
 * still enforces server-side RPC authorization per view.
 */
const ANALYTICS_CAPABILITY_KEYS: readonly CapabilityKey[] = [
  "overview",
  "reception",
  "queue",
  "schedule",
  "worklist",
  "billing",
  "rails",
  "lab",
  "pharmacy",
  "operations",
];

export const WORKSTATION_GROUPS = ["Workspace", "Front desk", "Clinical care", "Billing", "Administration", "Account"] as const;
export type WorkstationDestination = {
  key: string;
  href: string;
  label: string;
  section: (typeof WORKSTATION_GROUPS)[number];
  keywords: string;
};
type DeskLink = NavLink & WorkstationDestination;

export const NAV_LINKS: readonly DeskLink[] = [
  { key: "overview", href: "/", label: "My workspace", section: "Workspace", keywords: "home overview dashboard" },
  { key: "analytics", href: "/dashboard", label: "Analytics", section: "Workspace", keywords: "charts metrics timeframe performance" },
  { key: "reception", href: "/reception", label: "Find a patient", section: "Front desk", keywords: "lookup reception registration CNIC QR" },
  { key: "queue", href: "/queue", label: "Waiting room", section: "Front desk", keywords: "queue arrivals check in" },
  { key: "schedule", href: "/schedule", label: "Appointments", section: "Front desk", keywords: "schedule booking calendar" },
  { key: "dental", href: "/schedule/dental", label: "Dental chairs", section: "Front desk", keywords: "dental chair schedule waitlist teeth" },
  { key: "worklist", href: "/worklist", label: "My clinical work", section: "Clinical care", keywords: "worklist orders open visits drafts" },
  { key: "billing", href: "/billing", label: "Invoices", section: "Billing", keywords: "billing balances receipts" },
  { key: "rails", href: "/rails", label: "Payments & settlements", section: "Billing", keywords: "rails ledger batches collections" },
  { key: "lab", href: "/lab", label: "Lab orders", section: "Clinical care", keywords: "laboratory diagnostics reports" },
  { key: "pharmacy", href: "/pharmacy", label: "Pharmacy", section: "Clinical care", keywords: "dispense prescriptions refill" },
  { key: "merge", href: "/merge", label: "Duplicate records", section: "Administration", keywords: "merge patients" },
  { key: "operations", href: "/operations", label: "Access reviews & operations", section: "Administration", keywords: "break-glass emergency incidents" },
  { key: "sessions", href: "/sessions", label: "Signed-in devices", section: "Account", keywords: "sessions security" },
  { key: "outbox", href: "/outbox", label: "Sync status", section: "Account", keywords: "outbox offline synchronization" },
];

/** Unknown, missing or non-boolean capabilities hide their link. No capability set means no links. */
export function visibleLinks(capabilities: Capabilities | null): readonly DeskLink[] {
  if (!capabilities) return [];
  const hasAnalytics = ANALYTICS_CAPABILITY_KEYS.some(
    (cap) => capabilities[cap] === true,
  );
  return NAV_LINKS.filter((link) => {
    if (link.key === "analytics") return hasAnalytics;
    return capabilities[link.key] === true;
  });
}

/** ADR-0016 C-7 — exact contract of public.api_get_my_facilities() (migration …0188). */
export type FacilityRow = { organization_id: string; name: string; role: string };

/** Account-level destinations use the same audience as the underlying pages. */
export function workstationDestinations(capabilities: Capabilities | null, facilities: readonly FacilityRow[]): WorkstationDestination[] {
  // operations is staff.manage at the active facility, which also covers a solo owner's grant.
  const canManageStaff = capabilities?.operations === true
    || facilities.some((f) => ["clinic_admin", "hospital_admin", "lab_admin", "super_admin"].includes(f.role));
  const items: WorkstationDestination[] = [...visibleLinks(capabilities)];
  items.push(
    { key: "verify", href: "/verify", label: "Verify a certificate", section: "Administration", keywords: "WMC QR medical certificate verification" },
    { key: "staff", href: "/staff", label: canManageStaff ? "Staff & invitations" : "Accept staff invitation", section: canManageStaff ? "Administration" : "Account", keywords: "staff roles invites permissions" },
    { key: "onboarding", href: "/onboarding/register-organization", label: "Register an organization", section: "Account", keywords: "onboarding new clinic hospital" },
  );
  // Wave 13 destinations (contract §5): each page enforces its own authority server-side.
  if (capabilities?.reception === true) {
    items.push(
      { key: "reception-intake", href: "/reception/intake", label: "Patient intake", section: "Front desk", keywords: "intake new patient walk-in form" },
      { key: "reception-claims", href: "/reception/claims", label: "Record claims", section: "Front desk", keywords: "claim code link patient record" },
    );
  }
  if (capabilities?.lab === true) {
    items.push(
      { key: "lab-menu", href: "/lab/menu", label: "Test menu", section: "Clinical care", keywords: "lab tests prices catalogue" },
      { key: "lab-bookings", href: "/lab/bookings", label: "Lab bookings", section: "Clinical care", keywords: "lab appointments sample collection" },
    );
  }
  if (facilities.some((f) => ["clinic_admin", "hospital_admin", "lab_admin"].includes(f.role))) {
    items.push({ key: "public-profile", href: "/settings/public-profile", label: "Public profile", section: "Administration", keywords: "directory listing find care profile" });
  }
  if (facilities.some((f) => f.role === "super_admin")) {
    items.push(
      { key: "platform", href: "/platform", label: "Organization approvals", section: "Administration", keywords: "platform governance verification" },
      { key: "practitioner-verifications", href: "/platform/practitioner-verifications", label: "Practitioner verifications", section: "Administration", keywords: "PMDC doctor dentist solo practice review" },
      { key: "directory-moderation", href: "/platform/directory-moderation", label: "Directory moderation", section: "Administration", keywords: "public profiles publish review" },
      { key: "feature-flags", href: "/platform/feature-flags", label: "Feature switches", section: "Administration", keywords: "flags switches rollout settings dental" },
    );
  }
  return items;
}

export type FacilitiesResult = {
  facilities: FacilityRow[];
  error: string | null;
};

/**
 * Single source for the active org: the caller's active facilities as returned by
 * the RPC. Distinguishes RPC errors from empty memberships so callers can surface
 * rate-limit or network failures instead of masquerading as "no facility".
 */
export async function readMyFacilitiesResult(
  supabase: SupabaseClient,
): Promise<FacilitiesResult> {
  const { data, error } = await supabase.rpc("api_get_my_facilities");
  if (error) return { facilities: [], error: error.message };
  if (!Array.isArray(data)) return { facilities: [], error: "invalid_facilities_response" };
  return { facilities: data as FacilityRow[], error: null };
}

/**
 * Single source for the active org: the caller's active facilities as returned by
 * the RPC. No parallel facility_memberships SELECT, no facilities.limit(1).
 */
export async function readMyFacilities(supabase: SupabaseClient): Promise<FacilityRow[]> {
  const { facilities } = await readMyFacilitiesResult(supabase);
  return facilities;
}

/**
 * Exactly one distinct concrete organization resolves it. Zero, several, or a
 * malformed row fail closed — the caller then shows a "no facility selected"
 * state, never a blank nav and never a silent first pick (C-8, S-4, TI-01).
 */
export function resolveOrganizationId(facilities: readonly FacilityRow[]): string | null {
  const orgs = new Set(
    facilities
      .map((row) => row?.organization_id)
      .filter((id): id is string => typeof id === "string" && id.length > 0),
  );
  return orgs.size === 1 ? [...orgs][0] : null;
}

/** G-18 — short-TTL per-(userId, organizationId) capability cache. */
export const CAPABILITY_CACHE_TTL_MS = 20_000;
export const CAPABILITY_CACHE_MAX_ENTRIES = 500;

type CapabilityCacheEntry = {
  value: Capabilities;
  expiresAt: number;
};

export type CapabilityCache = {
  get: (userId: string, organizationId: string) => Capabilities | undefined;
  set: (userId: string, organizationId: string, value: Capabilities) => void;
  invalidateUser: (userId: string) => void;
  clear: () => void;
  readonly size: number;
};

export type CapabilityCacheOptions = {
  ttlMs?: number;
  maxEntries?: number;
  now?: () => number;
};

/**
 * Fail-closed, bounded, short-TTL in-memory cache keyed strictly by
 * `${userId}:${organizationId}`. Errors and nulls are never stored, and
 * callers receive a shallow copy so mutations cannot poison the cache.
 */
export function createCapabilityCache(options?: CapabilityCacheOptions): CapabilityCache {
  const ttlMs = options?.ttlMs ?? CAPABILITY_CACHE_TTL_MS;
  const maxEntries = options?.maxEntries ?? CAPABILITY_CACHE_MAX_ENTRIES;
  const now = options?.now ?? (() => Date.now());
  const store = new Map<string, CapabilityCacheEntry>();

  const cacheKey = (userId: string, organizationId: string) => `${userId}:${organizationId}`;

  return {
    get(userId: string, organizationId: string): Capabilities | undefined {
      if (!userId || !organizationId) return undefined;
      const key = cacheKey(userId, organizationId);
      const entry = store.get(key);
      if (!entry) return undefined;
      if (entry.expiresAt <= now()) {
        store.delete(key);
        return undefined;
      }
      return { ...entry.value };
    },
    set(userId: string, organizationId: string, value: Capabilities): void {
      if (!userId || !organizationId || !value || maxEntries <= 0 || ttlMs <= 0) return;
      const key = cacheKey(userId, organizationId);
      if (store.has(key)) store.delete(key);
      while (store.size >= maxEntries) {
        const oldest = store.keys().next().value;
        if (oldest === undefined) break;
        store.delete(oldest);
      }
      store.set(key, { value: { ...value }, expiresAt: now() + ttlMs });
    },
    invalidateUser(userId: string): void {
      if (!userId) return;
      const prefix = `${userId}:`;
      for (const key of store.keys()) {
        if (key.startsWith(prefix)) store.delete(key);
      }
    },
    clear(): void {
      store.clear();
    },
    get size(): number {
      return store.size;
    },
  };
}

export const defaultCapabilityCache = createCapabilityCache();

export type ReadCapabilitiesOptions = {
  userId?: string | null;
  cache?: CapabilityCache;
};

/** PostgREST returns jsonb; only strict booleans under known keys count as granted. */
export async function readDashboardCapabilities(
  supabase: SupabaseClient,
  organizationId: string,
  options?: ReadCapabilitiesOptions,
): Promise<Capabilities | null> {
  if (!organizationId) return null;

  const userId = options?.userId ?? null;
  const cache = options?.cache ?? defaultCapabilityCache;
  if (userId) {
    const cached = cache.get(userId, organizationId);
    if (cached) return cached;
  }

  const { data, error } = await supabase.rpc("api_get_my_dashboard_capabilities", {
    p_organization_id: organizationId,
  });
  if (error || data === null || typeof data !== "object" || Array.isArray(data)) return null;

  const raw = data as Record<string, unknown>;
  const capabilities = {} as Capabilities;
  for (const key of CAPABILITY_KEYS) capabilities[key] = raw[key] === true;

  if (userId) {
    cache.set(userId, organizationId, capabilities);
  }
  return capabilities;
}
