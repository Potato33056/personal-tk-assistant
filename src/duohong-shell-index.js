// Bump when the catalogue geometry or trim measurements change.
export const shellIndexVersion = 1;

export async function imageDigest(blob) {
  const hash = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function cachedGeometry(entry, blob, records) {
  const record = records?.[new URL(entry.url).pathname.split('/').pop()];
  if (!record || !record.geometry || !Array.isArray(record.geometry.lenses) ||
      !record.geometry.window || !record.geometry.trim ||
      JSON.stringify(record.frame) !== JSON.stringify(entry.shellFrame) ||
      JSON.stringify(record.accessories) !== JSON.stringify(entry.visibleAccessories ?? [])) return null;
  try {
    return await imageDigest(blob) === record.digest ? record.geometry : null;
  } catch {
    return null;
  }
}
