"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function SettingsRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/settings/providers");
  }, [router]);

  return (
    <div className="flex h-screen items-center justify-center">
      <p className="text-secondary text-sm">Redirecting to AI Provider Settings...</p>
    </div>
  );
}
