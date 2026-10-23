import { fetchClient } from "./client";

export interface OrganizationUser {
  id: string;
  email: string;
  full_name: string;
  role: string;
  organization_id: string;
  created_at: string;
}

export interface OrganizationRead {
  id: string;
  name: string;
  subscription_tier: string;
  created_at: string;
  users: OrganizationUser[];
}

export async function fetchOrganization(): Promise<OrganizationRead> {
  return fetchClient("/organizations/me");
}
