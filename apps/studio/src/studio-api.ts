export async function studioPost(path: string, data: object, signal?: AbortSignal) {
  const response = await fetch(`/api/studio/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    ...(signal ? { signal } : {}),
  });
  return checked(response);
}

export async function studioUpload(game: string, target: { asset: string } | { scene: string }, file: File) {
  return upload('attach-file', game, target, file);
}

export async function studioImport(game: string, asset: { id: string; title: string; source: string; rights: string }, file: File) {
  return upload('import-asset', game, asset, file);
}

async function upload(route: string, game: string, fields: Record<string, string>, file: File) {
  const query = new URLSearchParams({ game, name: file.name, ...fields });
  return checked(await fetch('/api/studio/' + route + '?' + query, {
    method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
  }));
}

async function checked(response: Response) {
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? 'Studio could not complete the request.');
  }
  return response;
}
export async function studioGet(path: string, query: Record<string, string>, signal?: AbortSignal) {
  const response = await fetch(`/api/studio/${path}?${new URLSearchParams(query)}`, signal ? { signal } : undefined);
  return checked(response);
}
