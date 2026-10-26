"use client";

import { useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, KeyRound, Loader2, ShieldCheck, UserRound } from "lucide-react";
import { PageHeader, SectionHeading } from "@/components/editorial";
import { Button, Input } from "@/components/ui";
import { fetchClient } from "@/lib/api/client";

interface AccountProfile {
  id: string;
  email: string;
  full_name: string;
  role: string;
  organization_id: string;
  created_at: string;
  is_platform_admin: boolean;
}

const MIN_PASSWORD = 8;

const dateFormat = new Intl.DateTimeFormat(undefined, { year: "numeric", month: "short", day: "numeric" });

function formatDate(value: string | null | undefined) {
  if (!value) return "—";
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "—" : dateFormat.format(parsed);
}

export default function AccountSettingsPage() {
  const queryClient = useQueryClient();
  const [form, setForm] = useState({ current_password: "", new_password: "", confirm_password: "" });
  const [notice, setNotice] = useState<string | null>(null);

  const profileQuery = useQuery<AccountProfile>({
    queryKey: ["auth-me"],
    queryFn: () => fetchClient("/auth/me"),
  });

  const changeMutation = useMutation({
    mutationFn: () =>
      fetchClient("/auth/password/change", {
        method: "POST",
        body: JSON.stringify({
          current_password: form.current_password,
          new_password: form.new_password,
        }),
      }),
    onSuccess: () => {
      setForm({ current_password: "", new_password: "", confirm_password: "" });
      setNotice("Password updated. Every other device was signed out.");
      queryClient.invalidateQueries({ queryKey: ["auth-me"] });
    },
  });

  const profile = profileQuery.data;
  const tooShort = form.new_password.length > 0 && form.new_password.length < MIN_PASSWORD;
  const mismatch = form.confirm_password.length > 0 && form.confirm_password !== form.new_password;
  const apiError = changeMutation.error instanceof Error ? changeMutation.error.message : null;
  const blocked = !form.current_password || tooShort || mismatch || !form.confirm_password;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (blocked) return;
    setNotice(null);
    changeMutation.mutate();
  };

  return (
    <div className="flex-1 overflow-y-auto bg-background custom-scrollbar">
      <div className="mx-auto max-w-4xl space-y-10 px-5 py-10 lg:px-8 lg:py-14">
        <PageHeader
          index="01"
          kicker="Settings / Account"
          title="Your account."
          description="The credentials Metis signs you in with. Every account on the platform can change its own password here."
          meta="Any role"
        />

        <section className="space-y-5">
          <SectionHeading index="01" title="Identity" meta={profile ? profile.email : undefined} />
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-card">
            {profileQuery.isPending ? (
              <div className="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.12em] text-secondary">
                <Loader2 className="h-4 w-4 animate-spin text-primary" /> Loading account
              </div>
            ) : profileQuery.error ? (
              <p className="text-sm text-primary">
                {profileQuery.error instanceof Error ? profileQuery.error.message : "Could not read your account."}
              </p>
            ) : profile ? (
              <div className="flex flex-wrap items-start gap-5">
                <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <UserRound className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-display text-2xl leading-tight text-foreground">{profile.full_name}</p>
                  <p className="mt-1 truncate text-sm text-secondary">{profile.email}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <span className="tag">{profile.role}</span>
                    {profile.is_platform_admin ? <span className="tag tag-accent">platform admin</span> : null}
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
                  <Fact label="Member since" value={formatDate(profile.created_at)} />
                  <Fact label="Organization" value={profile.organization_id.slice(0, 8)} mono />
                  <Fact label="Account ID" value={profile.id.slice(0, 8)} mono />
                </dl>
              </div>
            ) : null}
          </div>
        </section>

        <section className="space-y-5">
          <SectionHeading index="02" title="Password" meta={`At least ${MIN_PASSWORD} characters`} />
          <form
            onSubmit={submit}
            className="space-y-5 rounded-2xl border border-border bg-surface p-6 shadow-card"
          >
            <div className="flex items-start gap-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <KeyRound className="h-4 w-4" />
              </span>
              <p className="text-sm leading-relaxed text-secondary">
                Changing the password keeps this device signed in and signs out every other session on the
                account. It does not change your organization&apos;s membership or subscription tier.
              </p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <Field
                id="current-password"
                label="Current password"
                type="password"
                autoComplete="current-password"
                value={form.current_password}
                onChange={(value) => setForm((f) => ({ ...f, current_password: value }))}
              />
              <div className="hidden sm:block" aria-hidden />
              <Field
                id="new-password"
                label="New password"
                type="password"
                autoComplete="new-password"
                value={form.new_password}
                onChange={(value) => setForm((f) => ({ ...f, new_password: value }))}
                hint={tooShort ? `Use at least ${MIN_PASSWORD} characters.` : undefined}
              />
              <Field
                id="confirm-password"
                label="Confirm new password"
                type="password"
                autoComplete="new-password"
                value={form.confirm_password}
                onChange={(value) => setForm((f) => ({ ...f, confirm_password: value }))}
                hint={mismatch ? "The two passwords do not match." : undefined}
              />
            </div>

            {apiError ? (
              <p className="flex items-center gap-2 text-sm text-primary">
                <ShieldCheck className="h-4 w-4 shrink-0" /> {apiError}
              </p>
            ) : null}

            {notice ? (
              <p className="flex items-center gap-2 text-sm text-accent">
                <CheckCircle2 className="h-4 w-4 shrink-0" /> {notice}
              </p>
            ) : null}

            <div className="flex items-center gap-3 pt-1">
              <Button type="submit" disabled={blocked || changeMutation.isPending} className="px-6 py-3">
                {changeMutation.isPending ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" /> Updating
                  </>
                ) : (
                  "Change password"
                )}
              </Button>
              <span className="text-[11px] font-medium uppercase tracking-[0.12em] text-secondary/60">
                {blocked ? "Fill every field to enable" : "Ready to save"}
              </span>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}

function Fact({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-[10px] font-medium uppercase tracking-[0.1em] text-secondary/60">{label}</dt>
      <dd className={`mt-1 text-[13px] text-foreground ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}

function Field({
  id,
  label,
  type,
  autoComplete,
  value,
  onChange,
  hint,
}: {
  id: string;
  label: string;
  type: string;
  autoComplete: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
}) {
  return (
    <div>
      <label
        htmlFor={id}
        className="mb-2 block text-[11px] font-medium uppercase tracking-[0.12em] text-secondary"
      >
        {label}
      </label>
      <Input
        id={id}
        name={id}
        type={type}
        autoComplete={autoComplete}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {hint ? <p className="mt-2 text-[11px] text-primary/80">{hint}</p> : null}
    </div>
  );
}
