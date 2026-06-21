import { cn } from "@/lib/utils";

function Skeleton({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "animate-shimmer rounded-md bg-zinc-800/50 bg-gradient-to-r from-transparent via-zinc-700/50 to-transparent bg-[length:200%_100%]",
        className
      )}
      {...props}
    />
  );
}

export { Skeleton };
