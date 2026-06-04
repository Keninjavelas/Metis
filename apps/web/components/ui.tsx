import clsx from "clsx";
import Link from "next/link";
import type { ButtonHTMLAttributes, InputHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Button({
  className,
  variant = "primary",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" }) {
  return (
    <button
      className={clsx(
        "rounded-full px-5 py-3 text-sm font-semibold transition",
        variant === "primary" && "bg-ink text-white hover:bg-slate-700",
        variant === "secondary" && "bg-ember text-white hover:bg-orange-700",
        variant === "ghost" && "border border-ink/15 bg-white/70 text-ink hover:bg-white",
        className,
      )}
      {...props}
    />
  );
}

export function LinkButton({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <Link
      href={href}
      className={clsx(
        "inline-flex rounded-full border border-ink/15 bg-white/70 px-5 py-3 text-sm font-semibold text-ink transition hover:bg-white",
        className,
      )}
    >
      {children}
    </Link>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={clsx(
        "w-full rounded-2xl border border-ink/10 bg-white/80 px-4 py-3 text-sm text-ink outline-none ring-0 transition placeholder:text-slate-400 focus:border-ember",
        props.className,
      )}
    />
  );
}

export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={clsx(
        "min-h-40 w-full rounded-3xl border border-ink/10 bg-white/80 px-4 py-4 text-sm text-ink outline-none ring-0 transition placeholder:text-slate-400 focus:border-ember",
        props.className,
      )}
    />
  );
}

export function Badge({ children, tone = "default" }: { children: React.ReactNode; tone?: "default" | "warm" | "olive" }) {
  return (
    <span
      className={clsx(
        "inline-flex rounded-full px-3 py-1 text-xs font-semibold uppercase tracking-[0.18em]",
        tone === "default" && "bg-ink/10 text-ink",
        tone === "warm" && "bg-ember/12 text-ember",
        tone === "olive" && "bg-olive/15 text-olive",
      )}
    >
      {children}
    </span>
  );
}
