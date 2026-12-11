export function EmBreve({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div>
      <h1 className="text-xl font-bold">{titulo}</h1>
      <div className="card mt-4 text-[var(--mut)]">{texto}</div>
    </div>
  );
}
