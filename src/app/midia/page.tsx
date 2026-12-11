import { Galeria } from "@/components/Galeria";

export default function Page() {
  return (
    <Galeria
      tabela="midias"
      bucket="midias"
      titulo="Imagens e vídeos"
      descricao="Fotos e vídeos dos cultos e eventos. Todo mundo da equipe pode subir e baixar."
      campoTexto="legenda"
      placeholderTexto="Legenda (ex.: Santa Ceia 13/12)"
    />
  );
}
