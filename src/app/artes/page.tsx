import { Galeria } from "@/components/Galeria";

export default function Page() {
  return (
    <Galeria
      tabela="artes"
      bucket="artes"
      titulo="Artes da semana"
      descricao="Artes que vão ser postadas. Todo mundo da equipe pode subir foto ou vídeo."
      campoTexto="titulo"
      placeholderTexto="Título (ex.: Culto de domingo)"
      campoData="data_postagem"
      rotuloData="Data da postagem (opcional)"
    />
  );
}
