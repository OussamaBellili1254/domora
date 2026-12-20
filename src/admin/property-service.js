// All database and storage calls use the signed-in user's Supabase client and RLS.
const MAX_IMAGE_SIZE = 10 * 1024 * 1024;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export async function saveProperty({supabase, property, savedId, form, images, watermark, onId, onImages, onProgress}) {
  for (const image of images) {
    if (image.kind !== 'new') continue;
    if (!IMAGE_TYPES.includes(image.file.type)) throw new Error('Choisissez des photos au format JPEG, PNG ou WebP.');
    if (image.file.size > MAX_IMAGE_SIZE) throw new Error('Chaque photo doit peser moins de 10 Mo.');
  }

  const fields = ['title','description','transaction_type','property_type','price','city','neighborhood','address','surface','bedrooms','bathrooms','floor','reference','features','featured'];
  const payload = Object.fromEntries(fields.map(key => [key, form[key]]));
  payload.updated_at = new Date().toISOString();
  let id = savedId;
  if (!id) {
    const result = await supabase.from('properties').insert({...payload, status:'Brouillon'}).select('id').single();
    if (result.error) throw result.error;
    id = result.data.id;
    onId(id);
  } else {
    const result = await supabase.from('properties').update(payload).eq('id', id).select('id').single();
    if (result.error) throw result.error;
  }

  // Keep each successful upload in form state so that retrying after an error
  // does not create another listing or upload that image twice.
  const working = [...images];
  const newCount = working.filter(image => image.kind === 'new').length;
  let done = 0;
  for (let index = 0; index < working.length; index++) {
    const image = working[index];
    if (image.kind !== 'new') continue;
    onProgress(`Envoi de la photo ${++done} sur ${newCount}…`);
    const imageId = crypto.randomUUID();
    const originalPath = `${id}/${imageId}-${image.file.name.replace(/[^a-zA-Z0-9.]/g, '_')}`;
    const publicPath = `${id}/${imageId}.webp`;
    const marked = await watermark(image.file);
    try {
      const original = await supabase.storage.from('property-originals').upload(originalPath, image.file);
      if (original.error) throw original.error;
      const publicImage = await supabase.storage.from('property-public').upload(publicPath, marked, {contentType:'image/webp'});
      if (publicImage.error) throw publicImage.error;
      const saved = await supabase.from('property_images').insert({property_id:id, image_path:publicPath, original_path:originalPath, display_order:index}).select().single();
      if (saved.error) throw saved.error;
      // Once the database row exists it is retained, even if preview generation fails.
      let previewUrl;
      try { previewUrl = (await supabase.storage.from('property-public').createSignedUrl(publicPath, 3600)).data?.signedUrl; } catch { /* A later reload can generate the preview. */ }
      working[index] = {...saved.data, kind:'existing', key:saved.data.id, url:previewUrl, file:image.file};
      onImages([...working]);
    } catch (error) {
      await Promise.allSettled([
        supabase.storage.from('property-originals').remove([originalPath]),
        supabase.storage.from('property-public').remove([publicPath])
      ]);
      throw error;
    }
  }

  for (let index = 0; index < working.length; index++) {
    const result = await supabase.from('property_images').update({display_order:index}).eq('id', working[index].id);
    if (result.error) throw result.error;
  }
  const removed = (property?.images || []).filter(old => !working.some(image => image.id === old.id));
  let cleanupWarning = false;
  if (removed.length) {
    const result = await supabase.from('property_images').delete().in('id', removed.map(image => image.id));
    if (result.error) throw result.error;
    const cleanup = await Promise.allSettled([
      supabase.storage.from('property-public').remove(removed.map(image => image.image_path)),
      supabase.storage.from('property-originals').remove(removed.map(image => image.original_path))
    ]);
    cleanupWarning = cleanup.some(result => result.status === 'rejected' || result.value.error);
  }
  const publication = await supabase.from('properties').update({status:form.status, updated_at:new Date().toISOString()}).eq('id', id).select('id').single();
  if (publication.error) throw publication.error;
  return {id, cleanupWarning};
}

export function moveImage(images, from, to) {
  if (to < 0 || to >= images.length || from === to) return images;
  const updated = [...images];
  const [image] = updated.splice(from, 1);
  updated.splice(to, 0, image);
  return updated;
}
