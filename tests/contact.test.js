import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {JSDOM, VirtualConsole} from 'jsdom';
import {DEFAULT_CONTACT, cleanPhone, whatsappLink, mapsLink} from '../src/contact.js';
import handler from '../api/contact.js';

const {outputFiles} = await build({entryPoints:['src/main.jsx'],bundle:true,write:false,format:'iife',platform:'browser',loader:{'.css':'empty'},
  define:{'import.meta.env.VITE_SUPABASE_URL':'"https://example.test"','import.meta.env.VITE_SUPABASE_ANON_KEY':'"cle-publique"','process.env.NODE_ENV':'"production"'},
  plugins:[{name:'supabase-test',setup(builder){builder.onResolve({filter:/^@supabase\/supabase-js$/},()=>({path:'supabase',namespace:'test'}));builder.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'export const createClient = () => window.__fakeSupabase;',loader:'js'}));}}]});
const property={id:'bien-1',title:'Villa à Tunis',reference:'DOM-42',status:'Publié',transaction_type:'Vente',property_type:'Villa',city:'Tunis',neighborhood:'',description:'Une villa.',surface:100,bedrooms:2,bathrooms:1,features:[],property_images:[]};
const waitFor=async predicate=>{for(let i=0;i<100;i++){if(predicate())return;await new Promise(r=>setTimeout(r,10))}throw Error('Interface attendue absente')};
async function open(path, settings=DEFAULT_CONTACT, notification='ok'){
 const console=new VirtualConsole();const errors=[];console.on('jsdomError',error=>errors.push(error.message));
 const dom=new JSDOM('<!doctype html><html><head><meta name="description"></head><body><div id="root"></div></body></html>',{url:'https://example.test'+path,runScripts:'dangerously',virtualConsole:console,pretendToBeVisual:true});
 let saved;
 dom.window.scrollTo=()=>{};dom.window.__fakeSupabase={from(table){
  if(table==='agency_settings')return {select:()=>({eq:()=>({maybeSingle:async()=>({data:settings})})})};
  if(table==='properties')return {select:()=>({order:async()=>({data:[property],error:null})})};
  if(table==='contact_messages')return {insert:async f=>{saved=f;return {error:null}}};
  throw Error('Table inattendue '+table);
 }};
 dom.window.fetch=async()=>notification==='ok'?{ok:true,json:async()=>({sent:true})}:{ok:false};
 dom.window.eval(outputFiles[0].text);await waitFor(()=>dom.window.document.querySelector('header')&&dom.window.document.querySelector('footer'));
 return {dom,errors,getSaved:()=>saved};
}
function links(element){return [...element.querySelectorAll('a')].map(a=>a.getAttribute('href'))}
test('numéros, carte et message WhatsApp encodés correctement',()=>{
 assert.equal(cleanPhone(DEFAULT_CONTACT.telephone),'+21650767571');assert.equal(whatsappLink(DEFAULT_CONTACT.whatsapp),'https://wa.me/21650767571');
 const link=whatsappLink(DEFAULT_CONTACT.whatsapp,'Réf. DOM-42 & villa');assert.equal(new URL(link).searchParams.get('text'),'Réf. DOM-42 & villa');
 assert.equal(new URL(mapsLink(DEFAULT_CONTACT.address)).searchParams.get('query'),'Tunis, Tunisie');
});
test('accueil et contact affichent les liens officiels depuis les paramètres',async()=>{
 for(const path of ['/','/contact']){const {dom,errors}=await open(path);try{const d=dom.window.document;await waitFor(()=>links(d).includes('mailto:domora117@gmail.com'));
 for(const scope of ['header','footer']){assert.ok(links(d.querySelector(scope)).includes('tel:+21650767571'));assert.ok(links(d.querySelector(scope)).includes('https://wa.me/21650767571'))}
 assert.ok(links(d).includes('mailto:domora117@gmail.com'));assert.ok(links(d).includes(mapsLink('Tunis, Tunisie')));
 assert.match(d.body.textContent,/Tunis, Tunisie/);assert.deepEqual(errors,[]);
 }finally{dom.window.close()}}
});
test('WhatsApp du bien contient son titre et sa référence',async()=>{const {dom,errors}=await open('/bien/bien-1');try{const d=dom.window.document;await waitFor(()=>d.querySelector('.contact-aside'));const wa=links(d.querySelector('.contact-aside')).find(h=>h.startsWith('https://wa.me/'));const u=new URL(wa);assert.equal(u.pathname,'/21650767571');assert.match(u.searchParams.get('text'),/Villa à Tunis/);assert.match(u.searchParams.get('text'),/DOM-42/);assert.deepEqual(errors,[])}finally{dom.window.close()}});
test('les changements de paramètres remplacent les coordonnées initiales',async()=>{const changed={...DEFAULT_CONTACT,telephone:'+216 11 222 333',whatsapp:'+216 11 222 333',email:'autre@example.com',address:'La Marsa, Tunisie'};const {dom}=await open('/contact',changed);try{await waitFor(()=>links(dom.window.document).includes('mailto:autre@example.com'));const all=links(dom.window.document);assert.ok(all.includes('tel:+21611222333'));assert.ok(all.includes('https://wa.me/21611222333'));assert.ok(!all.includes('mailto:domora117@gmail.com'))}finally{dom.window.close()}});
test('formulaire : notification indisponible sans perte du message enregistré',async()=>{const {dom,getSaved}=await open('/contact',DEFAULT_CONTACT,'erreur');try{const d=dom.window.document,form=d.querySelector('.contact-form');for(const [k,v] of Object.entries({name:'Test',telephone:'12345678',email:'test@example.com',message:'Bonjour'}))form.elements[k].value=v;form.dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));await waitFor(()=>d.querySelector('[role=status]'));assert.equal(getSaved().message,'Bonjour');assert.match(d.querySelector('[role=status]').textContent,/enregistré.*notification par e-mail n’a pas pu être envoyée/)}finally{dom.window.close()}});

function response(){return {code:0,data:null,status(code){this.code=code;return this},json(data){this.data=data;return this}}}
test('API : envoi uniquement à l’adresse publique de l’agence, validation et erreurs explicites',async()=>{
 const originalFetch=global.fetch;const names=['RESEND_API_KEY','CONTACT_FROM_EMAIL','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY'];const old=Object.fromEntries(names.map(n=>[n,process.env[n]]));
 Object.assign(process.env,{RESEND_API_KEY:'secret-test',CONTACT_FROM_EMAIL:'DOMORA <noreply@example.com>',VITE_SUPABASE_URL:'https://example.test',VITE_SUPABASE_ANON_KEY:'publique-test'});
 try{let sent;global.fetch=async(url,opts)=>{if(String(url).includes('/rest/v1/'))return {ok:true,json:async()=>[{email:'agence@example.com'}]};sent=JSON.parse(opts.body);return {ok:true}};
 const input={name:'Nom',telephone:'123',email:'client@example.com',message:'Bonjour',to:'pirate@example.com'};let res=response();await handler({method:'POST',body:input},res);assert.equal(res.code,200);assert.deepEqual(sent.to,['agence@example.com']);assert.equal(sent.reply_to,'client@example.com');
 res=response();await handler({method:'POST',body:{...input,email:'bad\n@example.com'}},res);assert.equal(res.code,400);
 global.fetch=async()=>({ok:false});res=response();await handler({method:'POST',body:input},res);assert.equal(res.code,503);
 delete process.env.RESEND_API_KEY;res=response();await handler({method:'POST',body:input},res);assert.equal(res.code,503);
 }finally{global.fetch=originalFetch;for(const n of names)old[n]===undefined?delete process.env[n]:process.env[n]=old[n]}
});
