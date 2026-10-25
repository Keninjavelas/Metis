import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign in",
  description:
    "Sign in to Metis to turn requirements into reviewed architecture, with risks, costs, and delivery evidence attached.",
};

export default function LoginLayout({ children }: { children: React.ReactNode }) {
  return children;
}
