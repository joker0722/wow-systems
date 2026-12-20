import React from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth";
import { getIpRateLimitStatus } from "@/lib/rate-limit";
import { WorkspaceShell } from "@/components/WorkspaceShell";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const user = await getSessionUser({ allowLocked: true });
  if (!user) {
    redirect("/login?expired=1");
  }

  const hdrs = await headers();
  const vercelIp = hdrs.get("x-vercel-forwarded-for")?.split(",")[0]?.trim();
  const realIp = hdrs.get("x-real-ip")?.trim();
  const xffParts = (hdrs.get("x-forwarded-for") || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  const ip = vercelIp || realIp || xffParts[xffParts.length - 1] || "127.0.0.1";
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
      initialLocked={Boolean(user.locked)}
      initialRateLimit={rateLimit}
    />
  );
}
