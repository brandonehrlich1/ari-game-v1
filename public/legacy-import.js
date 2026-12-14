// Recognize only the original photo inventory, independent of private image bytes.
// Any metadata edit outside the code-card rows keeps the normal review flow.
export async function originalPhotoImport(cards) {
  if (cards?.length !== 494 || cards.some(c=>c.scan || c.catalogImage)) return false;
  const rows = cards.map(c=>c.space==='CODE' ? [c.id,c.space] :
    Object.keys(c).filter(k=>!['imageUrl','originalPhoto'].includes(k)).sort().map(k=>[k,c[k]]));
  const digest = await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(rows)));
  return Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('') === 'f70bda6fb6d3682f5b4fd8fa86f63a06596f6c013b81d755f8e6c2b071674fbc';
}
