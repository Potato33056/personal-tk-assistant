const databaseName = 'tk-duohong-design-library';
const extensions = /\.(?:avif|bmp|gif|jpe?g|png|webp)$/i;
const readOnly = {mode: 'read'};

function openLibrary() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      request.result.createObjectStore('scopes', {keyPath: 'id'});
      request.result.createObjectStore('indices');
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function libraryTransaction(stores, mode, action) {
  const db = await openLibrary();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(stores, mode);
      transaction.oncomplete = () => resolve(request?.result);
      transaction.onabort = () => reject(transaction.error || new Error('图库设置操作中断'));
      const request = action(transaction);
    });
  } finally {
    db.close();
  }
}

export function loadDesignScopes() {
  return libraryTransaction('scopes', 'readonly', tx => tx.objectStore('scopes').getAll());
}

export function saveDesignScope(scope) {
  return libraryTransaction('scopes', 'readwrite', tx => tx.objectStore('scopes').put(scope));
}

export function removeDesignScope(id) {
  return libraryTransaction(['scopes', 'indices'], 'readwrite', tx => {
    tx.objectStore('scopes').delete(id);
    return tx.objectStore('indices').delete(id);
  });
}

export function loadDesignIndex(id) {
  return libraryTransaction('indices', 'readonly', tx => tx.objectStore('indices').get(id));
}

export function saveDesignIndex(id, index) {
  return libraryTransaction(['scopes', 'indices'], 'readwrite', tx => {
    const scope = tx.objectStore('scopes').get(id);
    scope.onsuccess = () => {
      if (scope.result?.recursive === index.recursive) tx.objectStore('indices').put(index, id);
    };
    return scope;
  });
}

export async function scopePermission(scope) {
  try {
    return await scope.handle.queryPermission(readOnly);
  } catch {
    return 'denied';
  }
}

export async function rememberDesignDirectory(handle) {
  return navigator.locks.request('tk-design-library-selection', async () => {
    const scopes = await loadDesignScopes();
    for (const scope of scopes) {
      if (await scope.handle.isSameEntry(handle)) {
        await saveDesignScope({...scope, handle});
        return;
      }
    }
    await saveDesignScope({id: crypto.randomUUID(), handle, recursive: true});
  });
}

export async function chooseDesignDirectory() {
  const handle = await window.showDirectoryPicker({mode: 'read', id: 'tk-design-library'});
  await rememberDesignDirectory(handle);
  return handle.name;
}

export function isDesignFilename(name) {
  return extensions.test(name);
}

export function designStem(name) {
  return name.replace(extensions, '');
}

export async function listDesignImages(scope, signal, onList) {
  const directories = [{handle: scope.handle, path: ''}];
  const entries = [];
  let skipped = 0;
  let nextNotice = 0;
  while (directories.length) {
    signal.throwIfAborted();
    const {handle, path} = directories.pop();
    try {
      for await (const child of handle.values()) {
        signal.throwIfAborted();
        const relative = path ? path + '/' + child.name : child.name;
        if (child.kind === 'directory' && scope.recursive) {
          directories.push({handle: child, path: relative});
        } else if (child.kind === 'file' && isDesignFilename(child.name)) {
          entries.push({name: child.name, relative, path: scope.handle.name + '/' + relative, handle: child});
        }
        if (onList && performance.now() >= nextNotice) {
          onList(entries.length);
          nextNotice = performance.now() + 250;
        }
      }
    } catch (error) {
      signal.throwIfAborted();
      if (!path) throw error;
      skipped++;
    }
  }
  return {entries, skipped};
}
