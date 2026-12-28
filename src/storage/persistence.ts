/** Asks the browser not to clear stored songs when it runs low on space. */
export async function requestPersistence(): Promise<'kept' | 'not-promised' | 'unsupported'> {
  // Older browsers, and pages not served over HTTPS, don't have this.
  const storage = navigator.storage as StorageManager | undefined;
  if (!storage?.persist) return 'unsupported';
  return (await storage.persist()) ? 'kept' : 'not-promised';
}
