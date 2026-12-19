import React from "react";
import { ErrorStateView } from "@/components/ErrorStateView";

export default function PreviewNotFoundPage() {
  return (
    <ErrorStateView
      code="404"
      badge="Esboço indisponível"
      title="Este esboço não foi encontrado"
      description="O link de visualização prévia pode ter sido removido ou digitado incorretamente. Solicite um novo link atualizado à equipe WOW Systems ou volte para a página inicial."
      icon="not-found"
      tone="amber"
    />
  );
}
