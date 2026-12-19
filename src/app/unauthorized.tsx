import React from "react";
import { ErrorStateView } from "@/components/ErrorStateView";

export default function UnauthorizedPage() {
  return (
    <ErrorStateView
      code="401"
      badge="Autenticação necessária"
      title="Sessão expirada ou não autorizada"
      description="Para continuar usando o WOW Systems, faça login novamente com o seu PIN de 6 dígitos."
      icon="unauthorized"
      tone="crimson"
      showLoginAction
    />
  );
}
