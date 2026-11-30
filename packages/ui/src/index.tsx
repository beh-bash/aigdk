export function GameShell({ title }: { title: string }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-neutral-950 px-6 text-neutral-100">
      <h1 className="text-3xl font-semibold">{title}</h1>
    </main>
  );
}

export function DialoguePanel({ speaker, text, portraits, choices, advance, assetUrl }: {
  speaker?: string | undefined;
  text: string;
  portraits: readonly { assetId?: string | undefined; position: 'left' | 'center' | 'right'; name: string }[];
  choices: readonly { id: string; text: string }[];
  advance: (choice?: string) => void;
  assetUrl: (id: string) => string | undefined;
}) {
  return <section className="game-dialogue" aria-label="Dialogue">
    <div className="dialogue-portraits" aria-hidden="true">
      {portraits.map(({ assetId, position }) => {
        const url = assetId ? assetUrl(assetId) : undefined;
        return url && <img alt="" src={url} key={position} data-position={position} draggable={false} />;
      })}
    </div>
    <div className="dialogue-text">
      <div aria-live="polite">{speaker && <strong>{speaker}</strong>}<p>{text}</p></div>
      <div className="dialogue-choices">{choices.length
        ? choices.map(({ id, text }) => <button type="button" key={id} onClick={() => advance(id)}>{text}</button>)
        : <button type="button" onClick={() => advance()}>Continue</button>}</div>
    </div>
  </section>;
}
