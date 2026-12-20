import test from 'node:test';
import assert from 'node:assert/strict';
import {moveImage, saveProperty} from '../src/admin/property-service.js';

function fakeSupabase() {
  const db = {properties:[], property_images:[]};
  const log = [];
  let counter = 0, publicUploads = 0;
  const api = {
    db, log, failPublicUpload:0,
    from(table) {
      const state = {table};
      const query = {
        insert(value){state.op='insert';state.value=value;return this},
        update(value){state.op='update';state.value=value;return this},
        delete(){state.op='delete';return this},
        eq(key,value){state.filter=[key,value];return this},
        in(key,values){state.filter=[key,values];return this},
        select(){return this},
        single(){return execute()},
        then(resolve,reject){return execute().then(resolve,reject)}
      };
      async function execute() {
        log.push({table, op:state.op, value:state.value});
        if(state.op==='insert') {
          const row={id:`id-${++counter}`,...state.value};db[table].push(row);return {data:{...row},error:null};
        }
        const [key,value]=state.filter;
        const matching=db[table].filter(row=>Array.isArray(value)?value.includes(row[key]):row[key]===value);
        if(state.op==='update')matching.forEach(row=>Object.assign(row,state.value));
        if(state.op==='delete')db[table]=db[table].filter(row=>!matching.includes(row));
        return {data:matching[0]||null,error:null};
      }
      return query;
    },
    storage:{from(bucket){return {
      async upload(path){log.push({bucket,op:'upload',path});if(bucket==='property-public'&&++publicUploads===api.failPublicUpload)return {error:new Error('échec du téléversement')};return {error:null}},
      async remove(paths){log.push({bucket,op:'remove',paths});return {error:null}},
      async createSignedUrl(path){return {data:{signedUrl:'https://images.test/'+path},error:null}}
    }}}
  };
  return api;
}
const baseForm={title:'Appartement',description:'Description',transaction_type:'Vente',property_type:'Appartement',price:120000,city:'Tunis',neighborhood:'',address:'',surface:80,bedrooms:2,bathrooms:1,floor:'1',reference:'REF-1',features:['Balcon','Garage'],featured:false,status:'Publié'};
const photo=name=>({kind:'new',key:name,file:{name,type:'image/jpeg',size:100}});
const watermark=async()=>new Blob(['photo'],{type:'image/webp'});

test('création en brouillon, photos ordonnées et publication finale',async()=>{
  const supabase=fakeSupabase();let id,images;
  const result=await saveProperty({supabase,property:null,savedId:null,form:baseForm,images:[photo('couverture.jpg'),photo('salon.jpg')],watermark,onId:value=>id=value,onImages:value=>images=value,onProgress:()=>{}});
  assert.equal(result.id,id);assert.equal(supabase.db.properties.length,1);assert.equal(supabase.db.properties[0].status,'Publié');
  assert.deepEqual(supabase.db.property_images.map(image=>image.display_order),[0,1]);assert.equal(images[0].kind,'existing');
  const first=supabase.log.find(entry=>entry.table==='properties'&&entry.op==='insert');assert.equal(first.value.status,'Brouillon');
  assert.equal(supabase.log.at(-1).value.status,'Publié');
});

test('une erreur de photo peut être corrigée sans dupliquer le bien ou les photos réussies',async()=>{
  const supabase=fakeSupabase();supabase.failPublicUpload=2;let id,images=[photo('une.jpg'),photo('deux.jpg')];
  const options=()=>({supabase,property:null,savedId:id,form:baseForm,images,watermark,onId:value=>id=value,onImages:value=>images=value,onProgress:()=>{}});
  await assert.rejects(saveProperty(options()),/téléversement/);
  assert.equal(supabase.db.properties.length,1);assert.equal(supabase.db.properties[0].status,'Brouillon');assert.equal(supabase.db.property_images.length,1);assert.equal(images[0].kind,'existing');
  await saveProperty(options());
  assert.equal(supabase.db.properties.length,1);assert.equal(supabase.db.property_images.length,2);assert.equal(supabase.db.properties[0].status,'Publié');
});

test('une photo invalide est refusée avant création du bien',async()=>{
  const supabase=fakeSupabase();const image=photo('image.heic');image.file.type='image/heic';
  await assert.rejects(saveProperty({supabase,property:null,savedId:null,form:baseForm,images:[image],watermark,onId:()=>{},onImages:()=>{},onProgress:()=>{}}),/JPEG, PNG ou WebP/);
  assert.equal(supabase.db.properties.length,0);
});

test('choisir une couverture conserve tous les autres éléments',()=>{
  const images=['une','deux','trois'];assert.deepEqual(moveImage(images,2,0),['trois','une','deux']);assert.deepEqual(images,['une','deux','trois']);assert.equal(moveImage(images,0,-1),images);
});

test('modification : couverture réordonnée, photo retirée et annonce dépubliée',async()=>{
  const supabase=fakeSupabase();
  supabase.db.properties.push({id:'bien-existant',...baseForm});
  const oldImages=[{id:'image-1',property_id:'bien-existant',image_path:'a.webp',original_path:'a.jpg',display_order:0},{id:'image-2',property_id:'bien-existant',image_path:'b.webp',original_path:'b.jpg',display_order:1}];
  supabase.db.property_images.push(...oldImages.map(image=>({...image})));
  const result=await saveProperty({supabase,property:{id:'bien-existant',images:oldImages},savedId:'bien-existant',form:{...baseForm,title:'Titre modifié',status:'Brouillon'},images:[{...oldImages[1],kind:'existing',key:'image-2'}],watermark,onId:()=>{},onImages:()=>{},onProgress:()=>{}});
  assert.equal(result.id,'bien-existant');assert.equal(supabase.db.properties[0].title,'Titre modifié');assert.equal(supabase.db.properties[0].status,'Brouillon');
  assert.deepEqual(supabase.db.property_images.map(image=>[image.id,image.display_order]),[['image-2',0]]);
  assert.ok(supabase.log.some(entry=>entry.bucket==='property-originals'&&entry.op==='remove'&&entry.paths.includes('a.jpg')));
});
