
export type AuditResult = "Success" | "Failed" | "Stopped";

export type AuditAction =
  | "workflow.created"
  | "workflow.updated"
  | "workflow.duplicated"
  | "workflow.deleted"
  | "workflow.execution_started"
  | "workflow.execution_completed"
  | "workflow.execution_stopped"
  | "workflow.execution_failed";

export type AuditLogEntry = {
  id: string;
  organizationId?: string;
  actor: string;
  action: AuditAction;
  module: string;
  description: string;
  result: AuditResult;
  timestamp: string;
  metadata?: Record<string, unknown>;
};

const AUDIT_STORAGE_KEY = "nexus-audit-logs-v1";
const MAX_AUDIT_ENTRIES = 1000;

function createId(): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getEntryOrganizationId(
  entry: Partial<AuditLogEntry>
): string | undefined {
  if (entry.organizationId) return entry.organizationId;

  const metadataOrganizationId = entry.metadata?.organizationId;

  return typeof metadataOrganizationId === "string"
    ? metadataOrganizationId
    : undefined;
}

export function readAuditLogs(
  organizationId?: string
): AuditLogEntry[] {
  try {
    const saved = localStorage.getItem(AUDIT_STORAGE_KEY);

    if (!saved) return [];

    const parsed: unknown = JSON.parse(saved);

    if (!Array.isArray(parsed)) return [];

    const logs = parsed as AuditLogEntry[];

    if (!organizationId) return logs;

    return logs.filter(
      (log) => getEntryOrganizationId(log) === organizationId
    );
  } catch (error) {
    console.error("NEXUS Vision: Could not read audit logs.", error);
    return [];
  }
}

export function writeAuditLog(
  entry: Omit<
    AuditLogEntry,
    "id" | "timestamp" | "actor"
  > & {
    actor?: string;
    organizationId?: string;
  }
): AuditLogEntry | null {
  try {
    const organizationId =
      entry.organizationId ?? getEntryOrganizationId(entry);

    const newEntry: AuditLogEntry = {
      ...entry,
      organizationId,
      id: createId(),
      actor: entry.actor ?? "Administrator",
      timestamp: new Date().toISOString(),
    };

    const currentLogs = readAuditLogs();

    const updatedLogs = [newEntry, ...currentLogs].slice(
      0,
      MAX_AUDIT_ENTRIES
    );

    localStorage.setItem(
      AUDIT_STORAGE_KEY,
      JSON.stringify(updatedLogs)
    );

    window.dispatchEvent(new Event("nexus-audit-logs-updated"));

    return newEntry;
  } catch (error) {
    console.error("NEXUS Vision: Could not write audit log.", error);
    return null;
  }
}

export function clearAuditLogs(organizationId?: string): void {
  try {
    if (!organizationId) {
      localStorage.removeItem(AUDIT_STORAGE_KEY);
    } else {
      const remainingLogs = readAuditLogs().filter(
        (log) => getEntryOrganizationId(log) !== organizationId
      );

      localStorage.setItem(
        AUDIT_STORAGE_KEY,
        JSON.stringify(remainingLogs)
      );
    }

    window.dispatchEvent(new Event("nexus-audit-logs-updated"));
  } catch (error) {
    console.error("NEXUS Vision: Could not clear audit logs.", error);
  }
}
