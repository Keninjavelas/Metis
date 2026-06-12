import clsx from "clsx";
import Link from "next/link";
import React, { type ButtonHTMLAttributes, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react";

export function Button({
  className,
  variant = "primary",
  size = "default",
  asChild,
  iconOnly,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { 
  variant?: "primary" | "secondary" | "ghost" | "outline"; 
  size?: "default" | "sm" | "lg" | "xl";
  asChild?: boolean; 
  iconOnly?: boolean 
}) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={clsx(
        "inline-flex items-center justify-center rounded-lg font-semibold transition-all focus:outline-none focus:ring-2 disabled:opacity-50 disabled:pointer-events-none active:scale-[0.98]",
        variant === "primary" && "bg-blue-600 text-white hover:bg-blue-700 focus:ring-blue-500/20 shadow-sm",
        (variant === "secondary" || variant === "outline") && "border border-border bg-white dark:bg-white/[0.03] text-foreground hover:bg-secondary/5 focus:ring-primary/10",
        variant === "ghost" && "text-secondary hover:text-foreground hover:bg-secondary/10",
        size === "default" && !iconOnly && "px-4 py-2 text-sm",
        size === "sm" && "px-3 py-1.5 text-xs",
        size === "lg" && "px-6 py-3 text-base",
        size === "xl" && "px-8 py-4 text-lg",
        iconOnly ? "p-2" : "",
        className,
      )}
      {...(props as any)}
    />
  );
}

// Add Slot-like behavior if not using a library
function Slot({ children, className, ...props }: any) {
  if (React.isValidElement(children)) {
    const childProps = (children.props as any) || {};
    return React.cloneElement(children, {
      ...props,
      ...childProps,
      className: clsx(className, childProps.className),
    } as any);
  }
  return null;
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
        "inline-flex items-center justify-center rounded-lg border border-border/60 bg-white dark:bg-white/[0.03] px-4 py-2 text-sm font-semibold text-foreground transition-all hover:bg-secondary/5 focus:outline-none focus:ring-2 focus:ring-primary/50",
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
        "w-full rounded-lg border border-border bg-background px-4 py-3 text-base text-foreground outline-none transition placeholder:text-secondary/50 focus:border-primary focus:ring-2 focus:ring-primary/20",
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
        "w-full rounded-lg border border-border bg-background px-4 py-3.5 text-base text-foreground outline-none transition placeholder:text-secondary/50 focus:border-primary focus:ring-2 focus:ring-primary/20",
        props.className,
      )}
    />
  );
}

export function Badge({ children, tone = "default", className }: { children: React.ReactNode; tone?: "default" | "warm" | "olive" | "primary"; className?: string }) {
  return (
    <span
      className={clsx(
        "inline-flex rounded-md px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider",
        tone === "default" && "bg-secondary/10 text-secondary border border-border/40",
        tone === "warm" && "bg-amber-500/10 text-amber-600 border border-amber-500/20",
        tone === "olive" && "bg-green-500/10 text-green-600 border border-green-500/20",
        tone === "primary" && "bg-blue-500/10 text-blue-600 border border-blue-500/20",
        className,
      )}
    >
      {children}
    </span>
  );
}
