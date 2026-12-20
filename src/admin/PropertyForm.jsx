import React, {useEffect, useState} from 'react';
import {Link} from 'react-router-dom';
import {ArrowRight, Eye, Upload} from 'lucide-react';
import {moveImage, saveProperty} from './property-service';

function ImagePreview({image}) {
  const [localUrl, setLocalUrl] = useState('');
  useEffect(() => {
    if (!image.file || image.url) return;
    const url = URL.createObjectURL(image.file);
    setLocalUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [image.file, image.url]);
  return image.url || localUrl ? <img src={image.url || localUrl} alt="Aperçu du bien"/> : <div className="admin-image-placeholder">Aperçu indisponible</div>;
}

export default function PropertyForm({property, onDone, onCancel, supabase, emptyForm, features, types, watermark, Field}) {
  const [form, setForm] = useState(property ? {...emptyForm, ...property} : {...emptyForm, features:[]});
  const [savedId, setSavedId] = useState(property?.id || null);
  const [images, setImages] = useState((property?.images || []).map(image => ({...image, kind:'existing', key:image.id})));
  const [custom, setCustom] = useState('');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const update = (key, value) => setForm(current => ({...current, [key]:value}));
  async function save(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      const result = await saveProperty({supabase, property, savedId, form, images, watermark, onId:setSavedId, onImages:setImages, onProgress:setProgress});
      onDone(result);
    } catch (error) {
      const known = error.message?.startsWith('Choisissez des photos') || error.message?.startsWith('Chaque photo');
      setError(known ? error.message : "L'enregistrement n'a pas abouti. Vérifiez les champs et votre connexion, puis réessayez. Les modifications déjà enregistrées seront conservées.");
    } finally { setBusy(false); setProgress(''); }
  }
  return <form className="editor" onSubmit={save}>
    <div className="editor-section"><h2>Informations générales</h2><div className="two">
      <Field label="Titre de l'annonce *"><input required value={form.title} onChange={e=>update('title',e.target.value)}/></Field>
      <Field label="Référence du bien *"><input required value={form.reference} onChange={e=>update('reference',e.target.value)}/></Field>
      <Field label="Type de transaction"><select value={form.transaction_type} onChange={e=>update('transaction_type',e.target.value)}><option>Vente</option><option>Location</option></select></Field>
      <Field label="Type de bien"><select value={form.property_type} onChange={e=>update('property_type',e.target.value)}>{types.map(t=><option key={t}>{t}</option>)}</select></Field>
      <Field label="Prix en DT *"><input type="number" min="0" step="0.01" required value={form.price} onChange={e=>update('price',e.target.value)}/></Field>
      <Field label="Surface en m² *"><input type="number" min="0" step="0.01" required value={form.surface} onChange={e=>update('surface',e.target.value)}/></Field>
      <Field label="Ville *"><input required value={form.city} onChange={e=>update('city',e.target.value)}/></Field>
      <Field label="Quartier"><input value={form.neighborhood} onChange={e=>update('neighborhood',e.target.value)}/></Field>
      <Field label="Adresse exacte (facultatif)"><input value={form.address} onChange={e=>update('address',e.target.value)}/></Field>
      <Field label="Étage"><input value={form.floor} onChange={e=>update('floor',e.target.value)}/></Field>
      <Field label="Nombre de chambres"><input type="number" min="0" step="1" value={form.bedrooms} onChange={e=>update('bedrooms',e.target.value)}/></Field>
      <Field label="Nombre de salles de bain"><input type="number" min="0" step="1" value={form.bathrooms} onChange={e=>update('bathrooms',e.target.value)}/></Field>
    </div><Field label="Description complète"><textarea rows="7" value={form.description} onChange={e=>update('description',e.target.value)}/></Field></div>
    <div className="editor-section"><h2>Caractéristiques</h2><p className="muted">Sélectionnez toutes les caractéristiques qui s'appliquent.</p><div className="checks">{[...new Set([...features,...form.features])].map(f=><label key={f}><input type="checkbox" checked={form.features.includes(f)} onChange={e=>update('features',e.target.checked?[...form.features,f]:form.features.filter(x=>x!==f))}/>{f}</label>)}</div><div className="custom-feature"><input placeholder="Ajouter une caractéristique" value={custom} onChange={e=>setCustom(e.target.value)}/><button type="button" className="btn outline" onClick={()=>{if(custom.trim())update('features',[...new Set([...form.features,custom.trim()])]);setCustom('')}}>Ajouter</button></div></div>
    <div className="editor-section"><h2>Photos du bien</h2><p className="muted">Choisissez une photo de couverture et réorganisez les photos. Un filigrane est ajouté aux photos publiques.</p><label className="upload"><Upload/> Ajouter des photos <input type="file" accept="image/jpeg,image/png,image/webp" multiple disabled={busy} onChange={e=>{const files=Array.from(e.currentTarget.files);setImages(current=>[...current,...files.map(file=>({kind:'new', key:crypto.randomUUID(), file}))]);e.currentTarget.value=''}}/></label><div className="image-editor">{images.map((image,index)=><div key={image.key}><ImagePreview image={image}/><div><button type="button" disabled={busy||index===0} onClick={()=>setImages(current=>moveImage(current,index,index-1))} aria-label="Déplacer la photo vers la gauche">←</button><button type="button" disabled={busy||index===images.length-1} onClick={()=>setImages(current=>moveImage(current,index,index+1))} aria-label="Déplacer la photo vers la droite">→</button><button type="button" disabled={busy} onClick={()=>setImages(current=>current.filter(item=>item.key!==image.key))} aria-label="Retirer la photo">×</button></div>{index===0?<small>Couverture</small>:<button type="button" className="cover-button" disabled={busy} onClick={()=>setImages(current=>moveImage(current,index,0))}>Choisir en couverture</button>}</div>)}</div></div>
    <div className="editor-section"><h2>Publication</h2><Field label="Statut"><select value={form.status} onChange={e=>update('status',e.target.value)}><option>Brouillon</option><option>Publié</option></select></Field><label className="check"><input type="checkbox" checked={form.featured} onChange={e=>update('featured',e.target.checked)}/> Mettre ce bien à la une</label></div>
    {error&&<p className="error" role="alert">{error}</p>}{progress&&<p role="status">{progress}</p>}
    <div className="editor-actions"><button type="button" className="btn outline" disabled={busy} onClick={onCancel}>Annuler</button>{savedId&&<Link className="btn outline" to={'/bien/'+savedId} target="_blank">Aperçu enregistré <Eye size={17}/></Link>}<button className="btn" disabled={busy}>{busy?'Enregistrement…':'Enregistrer le bien'} <ArrowRight size={16}/></button></div>
  </form>;
}
