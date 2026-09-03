import { fetchClient } from "./client";

export interface TeamMember {
  id: string;
  email: string;
  full_name: string;
  role: string;
  status: "Active" | "Pending";
  is_active: boolean;
  created_at: string;
}

export interface TeamMembersResponse {
  members: TeamMember[];
  seats_used: number;
  max_seats: number;
  subscription_tier: string;
}

export interface InviteUserPayload {
  email: string;
  role: string;
  full_name?: string;
}

export interface InviteUserResponse {
  message: string;
  user: TeamMember;
  invite_url: string;
}

export async function getTeamMembers(): Promise<TeamMembersResponse> {
  return fetchClient("/team/members");
}

export async function inviteTeamMember(data: InviteUserPayload): Promise<InviteUserResponse> {
  return fetchClient("/team/invite", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
}

export async function removeTeamMember(userId: string): Promise<{ message: string }> {
  return fetchClient(`/team/${userId}`, {
    method: "DELETE",
  });
}
