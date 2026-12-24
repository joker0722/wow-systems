"use client";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";

type Reply = { id: string; description: string; lead: { companyName: string } };
export function WhatsAppAlerts({ scope }: { scope: string }) {
  const [items, setItems] = useState<Reply[]>([]);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (document.hidden) return;
      const response = await fetch("/api/whatsapp/replies", { cache: "no-store" });
      const rows: Reply[] = response.ok ? await response.json() : [];
      if (active) setItems(rows.filter(row => !localStorage.getItem(scope + row.id)));
    };
    const poll = () => refresh().catch(() => {});
    poll();
    const timer = setInterval(poll, 30000);
    document.addEventListener("visibilitychange", poll);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [scope]);
  if (!items.length) return null;
  const item = items[0];
  return createPortal(<aside role="status" className="fixed bottom-20 right-4 z-50 w-80 max-w-[90vw] rounded-xl border border-emerald-500 bg-zinc-950 p-4 text-sm text-white shadow-xl">
    <strong>{item.lead.companyName} · {items.length} pendente(s)</strong>
    <p className="my-2 max-h-36 overflow-auto break-words">{item.description}</p>
    <button className="text-emerald-300" onClick={() => {
      localStorage.setItem(scope + item.id, "1");
      setItems(items.slice(1));
    }}>Marcar como lida</button>
  </aside>, document.body);
}
