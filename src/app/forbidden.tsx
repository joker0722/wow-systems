import React from "react";
import { ErrorStateView } from "@/components/ErrorStateView";

export default function ForbiddenPage() {
  return (
    <ErrorStateView
      code="403"
      badge="Permissão negada"
      title="Acesso restrito"
      description="Sua conta não tem permissão para visualizar este recurso. Caso precise de acesso administrativo, solicite liberação ao dono da agência."
      icon="forbidden"
      tone="amber"
      showLoginAction
    />
  );
}
