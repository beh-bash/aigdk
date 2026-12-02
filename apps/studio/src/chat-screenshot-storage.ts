const databaseName = 'aigdk-studio-chat-media';
const storeName = 'screenshots';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Could not open screenshot storage.'));
  });
}

export async function saveChatScreenshot(id: string, image: Blob): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(image, id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not save the screenshot.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Could not save the screenshot.'));
    });
  } finally { database.close(); }
}

export async function loadChatScreenshot(id: string): Promise<Blob | null> {
  const database = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readonly');
      const request = transaction.objectStore(storeName).get(id);
      request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null);
      request.onerror = () => reject(request.error ?? new Error('Could not load the screenshot.'));
    });
  } finally { database.close(); }
}

export async function deleteChatScreenshot(id: string): Promise<void> {
  const database = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).delete(id);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error ?? new Error('Could not remove the screenshot.'));
      transaction.onabort = () => reject(transaction.error ?? new Error('Could not remove the screenshot.'));
    });
  } finally { database.close(); }
}

export function chatScreenshotDataUrl(image: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => typeof reader.result === 'string' ? resolve(reader.result) : reject(new Error('Could not read the screenshot.'));
    reader.onerror = () => reject(reader.error ?? new Error('Could not read the screenshot.'));
    reader.readAsDataURL(image);
  });
}
