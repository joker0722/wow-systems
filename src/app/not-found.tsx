import React from "react";
import { ErrorStateView } from "@/components/ErrorStateView";

export default function NotFoundPage() {
  return (
    <ErrorStateView
      code="404"
      badge="Rota inexistente"
      title="Página não encontrada"
      description="O endereço que você tentou acessar não existe, foi movido ou está digitado incorretamente. Use o botão abaixo ou clique na logo no topo para voltar ao painel principal."
      icon="not-found"
      tone="crimson"
      showLoginAction
    />
  );
}
