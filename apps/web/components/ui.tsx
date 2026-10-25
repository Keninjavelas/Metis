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
  iconOnly?: boolean;
}) {
  const Comp = asChild ? Slot : "button";
  return (
    <Comp
      className={clsx(
        "btn",
        variant === "primary" && "btn-primary",
        (variant === "secondary" || variant === "outline") && "btn-secondary",
        variant === "ghost" && "btn-ghost",
        size === "default" && "text-2xs",
        size === "sm" && "px-3 py-2 text-2xs",
        size === "lg" && "px-6 py-3.5 text-xs",
        size === "xl" && "px-8 py-4 text-xs",
        iconOnly && "px-2.5 py-2.5",
        className,
      )}
      {...(props as any)}
    />
  );
}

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
        "btn btn-secondary px-4 py-2.5 text-2xs",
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
        "w-full rounded-xl border border-border bg-surface px-4 py-3 font-body text-base text-foreground shadow-xs outline-none transition-all placeholder:text-secondary/45 focus:border-primary/60 focus:ring-4 focus:ring-primary/10",
        props.className,
      )}
    />
  );
}

export function Textarea({
  ref,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  ref?: React.Ref<HTMLTextAreaElement>;
}) {
  return (
    <textarea
      ref={ref}
      {...props}
      className={clsx(
        "w-full rounded-xl border border-border bg-surface px-4 py-3.5 font-body text-base text-foreground shadow-xs outline-none transition-all placeholder:text-secondary/45 focus:border-primary/60 focus:ring-4 focus:ring-primary/10",
        props.className,
      )}
    />
  );
}

export function Badge({
  children,
  tone = "default",
  className,
}: {
  children: React.ReactNode;
  tone?: "default" | "warm" | "olive" | "primary";
  className?: string;
}) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10.5px] font-semibold",
        tone === "default" && "border-border bg-surface text-secondary",
        tone === "warm" && "border-amber-600/30 bg-amber-500/[0.08] text-amber-700 dark:text-amber-400",
        tone === "olive" && "border-accent/25 bg-accent/[0.08] text-accent",
        tone === "primary" && "border-primary/25 bg-primary/[0.08] text-primary",
        className,
      )}
    >
      {children}
    </span>
  );
}
