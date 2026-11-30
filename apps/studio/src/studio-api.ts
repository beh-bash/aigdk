export async function studioPost(path: string, data: object, signal?: AbortSignal) {
  const response = await fetch(`/api/studio/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
    ...(signal ? { signal } : {}),
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error ?? 'Studio could not complete the request.');
  }
  return response;
}
