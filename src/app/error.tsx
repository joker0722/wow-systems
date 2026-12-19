"use client";

import React, { useEffect } from "react";
import { ErrorStateView } from "@/components/ErrorStateView";

export default function AppErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[WOW Systems Error Boundary]", error);
  }, [error]);

  return (
    <ErrorStateView
      code="500"
      badge="Erro interno"
      title="Algo inesperado aconteceu"
      description="Encontramos uma instabilidade temporária ao carregar esta tela. Seus dados continuam salvos com segurança. Tente recarregar ou volte para o início."
      icon="server"
      tone="danger"
      digest={error?.digest}
      onRetry={reset}
    />
  );
}
