"use client";
import { useState } from "react";
export function ClientActions({ token, accepted, code }: { token: string; accepted: boolean; code: string }) {
  const [notice, set] = useState("");
  const [busy, lock] = useState(false);
  return (
    <div className="space-y-5">
      {code && (
        <div className="space-y-2">
          <h2 className="font-semibold">Pix Copia e Cola</h2>
          <p>Confira o beneficiário e o valor no banco antes de pagar. A baixa é manual.</p>
          <textarea readOnly value={code} className="w-full rounded border bg-transparent p-2" />
          <button
            onClick={() =>
              navigator.clipboard
                .writeText(code)
                .then(() => set("Código copiado"))
                .catch(() => set("Selecione e copie o código"))
            }
          >
            Copiar Pix
          </button>
        </div>
      )}
      <form
        className="space-y-3"
        onSubmit={async (e) => {
          e.preventDefault();
          lock(true);
          const body = new FormData(e.currentTarget).get("body");
          try {
            const r = await fetch("/api/cliente", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ token, body, action: accepted ? "ticket" : "accept" }),
            });
            if (r.ok) location.reload();
            else set("Não foi possível registrar. Confira os dados ou solicite outro link.");
          } catch {
            set("Verifique a conexão");
          } finally {
            lock(false);
          }
        }}
      >
        <label className="block">
          {accepted ? "Suporte e manutenção" : "Nome completo do responsável"}
          <textarea
            required
            name="body"
            minLength={4}
            maxLength={accepted ? 1200 : 120}
            className="mt-2 w-full rounded-xl border border-subtle bg-transparent p-3"
          />
        </label>
        {!accepted && (
          <label className="block">
            <input type="checkbox" required /> Li e aceito o contrato e os valores acima.
          </label>
        )}
        <button disabled={busy} className="rounded-xl bg-crimson px-4 py-3 text-white">
          {accepted ? "Abrir chamado" : "Confirmar aceite"}
        </button>
      </form>
      <p role="status">{notice}</p>
    </div>
  );
}
