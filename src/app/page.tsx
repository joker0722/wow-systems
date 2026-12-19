import React from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getIpRateLimitStatus } from "@/lib/rate-limit";
import { WorkspaceShell } from "@/components/WorkspaceShell";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser();
  if (!user) {
    redirect("/login");
  }

  const hdrs = await headers();
  const xff = hdrs.get("x-forwarded-for");
  const ip = xff?.split(",")[0]?.trim() || hdrs.get("x-real-ip")?.trim() || "127.0.0.1";
  const rateLimit = await getIpRateLimitStatus(ip);

  return (
    <WorkspaceShell
      initialUser={{
        id: user.id,
        name: user.name,
        role: user.role,
        brandAccess: user.brandAccess,
        activeBrand: user.activeBrand,
        dailyGoal: user.dailyGoal,
      }}
      initialRateLimit={rateLimit}
    />
  );
}
