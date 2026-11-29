export function GameShell({ title }: { title: string }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-neutral-950 px-6 text-neutral-100">
      <h1 className="text-3xl font-semibold">{title}</h1>
    </main>
  );
}
