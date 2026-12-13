
export type OrganizationStatus =
  | "pending"
  | "active"
  | "inactive"
  | "suspended"
  | "rejected";

export type Organization = {
  id: string;
  name: string;
  type: string;
  officialEmail: string;
  website: string;
  location: string;
  adminName: string;
  adminEmail: string;
  status: OrganizationStatus;
  createdAt: string;
  updatedAt: string;
};

const STORAGE_KEY = "nexus_organizations";

const initialOrganizations: Organization[] = [
  {
    id: "ORG-2026-001",
    name: "Police Operations",
    type: "Police / Law Enforcement",
    officialEmail: "contact@police.com",
    website: "",
    location: "India",
    adminName: "Organization Admin",
    adminEmail: "admin@police.com",
    status: "active",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "ORG-2026-002",
    name: "NEXUS Demo Workspace",
    type: "Enterprise",
    officialEmail: "demo@nexus.com",
    website: "",
    location: "India",
    adminName: "Demo Administrator",
    adminEmail: "demo@nexus.com",
    status: "active",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

export function getOrganizations(): Organization[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);

    if (!stored) {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify(initialOrganizations)
      );

      return initialOrganizations;
    }

    const parsed = JSON.parse(stored);

    return Array.isArray(parsed) ? parsed : initialOrganizations;
  } catch {
    return initialOrganizations;
  }
}

function saveOrganizations(organizations: Organization[]) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(organizations));
}

function generateOrganizationId(): string {
  const organizations = getOrganizations();

  const numbers = organizations
    .map((org) => Number(org.id.split("-").pop()))
    .filter(Number.isFinite);

  const nextNumber = Math.max(0, ...numbers) + 1;

  return `ORG-${new Date().getFullYear()}-${String(nextNumber).padStart(3, "0")}`;
}

export function createOrganization(
  data: Omit<
    Organization,
    "id" | "status" | "createdAt" | "updatedAt"
  >
): Organization {
  const organizations = getOrganizations();

  const duplicate = organizations.some(
    (org) =>
      org.name.toLowerCase() === data.name.trim().toLowerCase() ||
      org.officialEmail.toLowerCase() ===
        data.officialEmail.trim().toLowerCase()
  );

  if (duplicate) {
    throw new Error("An organization with this name or email already exists.");
  }

  const now = new Date().toISOString();

  const organization: Organization = {
    ...data,
    name: data.name.trim(),
    officialEmail: data.officialEmail.trim().toLowerCase(),
    adminEmail: data.adminEmail.trim().toLowerCase(),
    id: generateOrganizationId(),
    status: "pending",
    createdAt: now,
    updatedAt: now,
  };

  saveOrganizations([...organizations, organization]);

  return organization;
}

export function updateOrganization(
  id: string,
  updates: Partial<Omit<Organization, "id" | "createdAt">>
): Organization[] {
  const organizations = getOrganizations();

  const updated = organizations.map((org) =>
    org.id === id
      ? { ...org, ...updates, updatedAt: new Date().toISOString() }
      : org
  );

  saveOrganizations(updated);

  return updated;
}

export function updateOrganizationStatus(
  id: string,
  status: OrganizationStatus
): Organization[] {
  return updateOrganization(id, { status });
}

export function deleteOrganization(id: string): Organization[] {
  const organizations = getOrganizations();
  const updated = organizations.filter((org) => org.id !== id);

  saveOrganizations(updated);

  return updated;
}
