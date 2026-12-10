// Paste into DevTools on the original game or Studio origin in the original browser profile.
// This reads the legacy library and downloads an archive without changing its records.
async function exportLegacyAssetLibrary() {
  const dbName = 'sprite_suite_asset_store_v1';
  const indexKey = 'sprite_suite_asset_index_v1';
  const index = localStorage.getItem(indexKey);
  const mode = localStorage.getItem('sprite_suite_shell_mode_v1');
  const databaseRows = await new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName);
    let missing = false;
    request.onupgradeneeded = () => {
      missing = true;
      request.transaction.abort();
    };
    request.onerror = () => missing ? resolve([]) : reject(request.error);
    request.onblocked = () => reject(new Error('Close other tabs using this asset database and retry.'));
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('assets')) {
        db.close();
        resolve([]);
        return;
      }
      const transaction = db.transaction('assets', 'readonly');
      const rows = transaction.objectStore('assets').getAll();
      rows.onsuccess = () => resolve(rows.result);
      rows.onerror = () => reject(rows.error);
      transaction.oncomplete = () => db.close();
      transaction.onabort = () => db.close();
    };
  });

  const assets = [];
  for (const { id, record, blob } of databaseRows) {
    const dataUri = blob instanceof Blob ? await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    }) : null;
    assets.push({ id, record, dataUri });
  }
  const archive = { version: 1, origin: location.origin, exportedAt: new Date().toISOString(), index, mode, assets };
  const url = URL.createObjectURL(new Blob([JSON.stringify(archive)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'mm-legacy-asset-library.json';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  console.info(`Archived ${assets.length} browser asset records from ${location.origin}.`);
  return archive;
}
await exportLegacyAssetLibrary();
