"use client";
import { useEffect } from "react";
export function PreviewEvents({ slug }: { slug: string }) {
  useEffect(() => {
    if (navigator.doNotTrack === "1") return;
    function record(event: string) {
      const key = slug + event;
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, "1");
      void fetch("/api/preview-event", {
        method: "POST",
        body: JSON.stringify({ slug, event }),
        keepalive: true,
      }).catch(() => {});
    }
    const click = (e: MouseEvent) => {
      if (e.isTrusted && e.target instanceof Element && e.target.closest("a,button")) record("click");
    };
    record("view");
    document.addEventListener("click", click, true);
    return () => document.removeEventListener("click", click, true);
  }, [slug]);
  return null;
}
