"use client";

import { 
  Users, 
  UserPlus, 
  Shield, 
  Mail, 
  MoreHorizontal,
  Search,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Key,
  Filter,
  ArrowRight
} from "lucide-react";
import { Button, Input, Badge } from "@/components/ui";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";

const USERS = [
  { name: "Aryan", email: "aryan@acme.ai", role: "Principal Architect", status: "Active", lastSeen: "2h ago", avatar: "A" },
  { name: "Sarah Jenkins", email: "sarah.j@acme.ai", role: "Solution Architect", status: "Active", lastSeen: "5m ago", avatar: "S" },
  { name: "Michael Chen", email: "m.chen@acme.ai", role: "Security Reviewer", status: "Away", lastSeen: "1d ago", avatar: "M" },
  { name: "David Ross", email: "d.ross@acme.ai", role: "Platform Lead", status: "Active", lastSeen: "1h ago", avatar: "D" },
  { name: "Emma Wilson", email: "emma.w@acme.ai", role: "Compliance Officer", status: "Inactive", lastSeen: "1w ago", avatar: "E" },
];

export default function UserManagementPage() {
  return (
    <div className="flex-1 overflow-y-auto custom-scrollbar">
      <div className="max-w-7xl mx-auto py-16 px-12 space-y-16">
        {/* Header */}
        <header className="flex items-end justify-between">
          <div className="space-y-4">
            <div className="flex items-center gap-2 text-primary font-bold tracking-widest text-[10px] uppercase">
              <Shield className="h-3 w-3" />
              Identity & Access Management
            </div>
            <h1 className="text-5xl font-black tracking-tight text-foreground uppercase">User <span className="text-secondary/40">Directory</span></h1>
            <p className="text-xl text-secondary font-medium max-w-2xl">
              Manage enterprise identities, roles, and granular access permissions across the Metis platform.
            </p>
          </div>
          <Button size="xl" className="rounded-2xl gap-3 shadow-xl shadow-primary/20">
            <UserPlus className="h-5 w-5" />
            Invite Member
          </Button>
        </header>

        {/* Filters & Search */}
        <div className="flex items-center justify-between gap-6 p-4 rounded-3xl bg-white dark:bg-white/[0.02] border border-border/40">
          <div className="flex-1 relative">
            <Search className="absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-secondary/40" />
            <Input 
              placeholder="Search by name, email, or role..." 
              className="pl-12 h-12 bg-transparent border-transparent focus:ring-0 text-base" 
            />
          </div>
          <div className="flex items-center gap-3">
            <Button variant="outline" className="h-12 px-6 rounded-2xl gap-2 font-bold border-border/40">
              <Filter className="h-4 w-4" />
              Filter
            </Button>
            <div className="w-px h-8 bg-border/40" />
            <div className="flex items-center gap-2 px-4 py-2 rounded-xl bg-secondary/5 border border-border/40">
              <span className="text-xs font-bold text-secondary">Total:</span>
              <span className="text-sm font-black text-foreground">128 Members</span>
            </div>
          </div>
        </div>

        {/* User List */}
        <div className="rounded-[2.5rem] bg-white dark:bg-white/[0.02] border border-border/40 overflow-hidden shadow-sm">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-border/40 bg-secondary/5">
                <th className="px-8 py-6 text-[10px] font-black uppercase tracking-widest text-secondary/40">Identity</th>
                <th className="px-8 py-6 text-[10px] font-black uppercase tracking-widest text-secondary/40">Platform Role</th>
                <th className="px-8 py-6 text-[10px] font-black uppercase tracking-widest text-secondary/40">Status</th>
                <th className="px-8 py-6 text-[10px] font-black uppercase tracking-widest text-secondary/40">Last Presence</th>
                <th className="px-8 py-6 text-[10px] font-black uppercase tracking-widest text-secondary/40"></th>
              </tr>
            </thead>
            <tbody>
              {USERS.map((user, i) => (
                <tr key={i} className="border-b border-border/40 last:border-0 hover:bg-primary/[0.01] transition-colors group">
                  <td className="px-8 py-8">
                    <div className="flex items-center gap-4">
                      <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center font-black text-primary text-lg group-hover:scale-110 transition-transform">
                        {user.avatar}
                      </div>
                      <div className="space-y-1">
                        <p className="text-base font-black text-foreground">{user.name}</p>
                        <p className="text-xs font-bold text-secondary/40">{user.email}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-8 py-8">
                    <div className="flex items-center gap-2">
                      <Shield className="h-3.5 w-3.5 text-primary/40" />
                      <span className="text-sm font-bold text-secondary">{user.role}</span>
                    </div>
                  </td>
                  <td className="px-8 py-8">
                    <Badge 
                      tone={user.status === "Active" ? "olive" : user.status === "Away" ? "warm" : "default"}
                      className="px-3 py-1 rounded-full text-[9px] font-black tracking-widest uppercase"
                    >
                      {user.status}
                    </Badge>
                  </td>
                  <td className="px-8 py-8 text-sm font-bold text-secondary/60 tabular-nums">
                    {user.lastSeen}
                  </td>
                  <td className="px-8 py-8 text-right">
                    <button className="p-2 rounded-xl hover:bg-secondary/10 transition-colors">
                      <MoreHorizontal className="h-5 w-5 text-secondary/40" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* RBAC Overview */}
        <section className="grid grid-cols-12 gap-12">
          <div className="col-span-8 p-12 rounded-[2.5rem] bg-primary/[0.03] border border-primary/20 space-y-8 relative overflow-hidden">
            <div className="space-y-2 relative z-10">
              <h3 className="text-2xl font-black tracking-tight text-foreground uppercase italic">Security <span className="text-primary">Policy</span></h3>
              <p className="text-lg text-secondary font-medium leading-relaxed max-w-xl">
                Automatic Role-Based Access Control (RBAC) is enforced by the Metis Auth Service for all enterprise tenants.
              </p>
            </div>
            
            <div className="grid grid-cols-2 gap-6 relative z-10">
              <PolicyCard icon={Key} title="MFA Enforced" desc="All privileged accounts require hardware-backed authentication." />
              <PolicyCard icon={ShieldAlert} title="Audit Logging" desc="Every architectural decision is immutable and cryptographically signed." />
            </div>

            <div className="absolute -bottom-20 -right-20 w-64 h-64 bg-primary/10 blur-[80px] rounded-full" />
          </div>

          <div className="col-span-4 p-12 rounded-[2.5rem] bg-white dark:bg-white/[0.02] border border-border/40 space-y-8">
            <div className="space-y-1">
              <h4 className="text-[10px] font-black uppercase tracking-widest text-secondary/40">Quick Actions</h4>
              <p className="text-sm font-bold text-foreground">Security Review</p>
            </div>
            <div className="space-y-4">
              <Button variant="outline" className="w-full justify-between rounded-2xl h-14 px-6 font-bold border-border/40 group">
                Review Permissions
                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </Button>
              <Button variant="outline" className="w-full justify-between rounded-2xl h-14 px-6 font-bold border-border/40 group">
                Audit Trail
                <ArrowRight className="h-4 w-4 group-hover:translate-x-1 transition-transform" />
              </Button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

function PolicyCard({ icon: Icon, title, desc }: any) {
  return (
    <div className="p-6 rounded-3xl bg-white dark:bg-white/5 border border-white/10 space-y-4">
      <div className="p-3 rounded-2xl bg-primary/10 w-fit">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <div className="space-y-1">
        <h4 className="text-base font-black text-foreground">{title}</h4>
        <p className="text-xs text-secondary/60 font-medium leading-relaxed">{desc}</p>
      </div>
    </div>
  );
}
