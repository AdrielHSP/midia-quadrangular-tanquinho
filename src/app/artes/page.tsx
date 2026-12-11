import Link from "next/link";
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
      tituloExtra={
        <Link href="/pedidos" className="card mt-3 flex items-center justify-between text-sm">
          <span>🎨 <b>Pedidos de arte</b>: o que a equipe precisa que seja feito</span>
          <span className="text-[var(--mut)]">→</span>
        </Link>
      }
    />
  );
}
