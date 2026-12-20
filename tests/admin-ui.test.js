import test from 'node:test';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {JSDOM, VirtualConsole} from 'jsdom';

const {outputFiles} = await build({
  entryPoints:['src/main.jsx'], bundle:true, write:false, format:'iife', platform:'browser',
  loader:{'.css':'empty'},
  define:{'import.meta.env.VITE_SUPABASE_URL':'"https://example.test"','import.meta.env.VITE_SUPABASE_ANON_KEY':'"cle-publiable"','process.env.NODE_ENV':'"production"'},
  plugins:[{name:'supabase-de-test',setup(builder){
    builder.onResolve({filter:/^@supabase\/supabase-js$/},()=>({path:'supabase',namespace:'test'}));
    builder.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'export const createClient = () => window.__fakeSupabase;',loader:'js'}));
  }}]
});

function fakeClient(allowed) {
  let subscriber = () => {};
  return {
    from(table) {
      if(table==='agency_settings') return {select:()=>({eq:()=>({maybeSingle:async()=>({data:{}})})})};
      if(table==='properties') return {select:()=>({order:async()=>({data:[],error:null})})};
      throw Error('Table inattendue : '+table);
    },
    rpc:async()=>({data:allowed,error:null}),
    auth:{
      getSession:async()=>({data:{session:null}}),
      onAuthStateChange(fn){subscriber=fn;return {data:{subscription:{unsubscribe(){}}}}},
      async signInWithPassword(){subscriber('SIGNED_IN',{user:{id:'utilisateur-de-test'}});return {error:null}},
      async signOut(){subscriber('SIGNED_OUT',null);return {error:null}}
    }
  };
}
async function waitFor(predicate) {
  for(let i=0;i<100;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,10))}
  throw Error("L'interface attendue ne s'est pas affichée.");
}
async function openAdmin(allowed) {
  const errors=[];const console=new VirtualConsole();console.on('jsdomError',error=>errors.push(error.message));
  const dom=new JSDOM('<!doctype html><html><head><meta name="description" content=""></head><body><div id="root"></div></body></html>',{url:'https://example.test/admin',runScripts:'dangerously',virtualConsole:console,pretendToBeVisual:true});
  dom.window.scrollTo=()=>{};dom.window.__fakeSupabase=fakeClient(allowed);
  Object.defineProperty(dom.window.crypto,'randomUUID',{value:randomUUID,configurable:true});
  dom.window.URL.createObjectURL=file=>'blob:'+file.name;dom.window.URL.revokeObjectURL=()=>{};
  dom.window.eval(outputFiles[0].text);
  await waitFor(()=>dom.window.document.querySelector('input[type="email"]'));
  return {dom,errors};
}
function login(dom) {
  const d=dom.window.document;d.querySelector('input[type="email"]').value='admin@example.test';d.querySelector('input[type="password"]').value='mot-de-passe-de-test';
  d.querySelector('form').dispatchEvent(new dom.window.Event('submit',{bubbles:true,cancelable:true}));
}

test('connexion administrateur, choix de couverture et déconnexion dans l’interface simulée',async()=>{
  const {dom,errors}=await openAdmin(true);try {
    const d=dom.window.document;assert.equal(d.querySelector('.admin-shell'),null);login(dom);
    await waitFor(()=>d.querySelector('.admin-shell'));assert.match(d.querySelector('h1').textContent,/Tableau de bord/);
    [...d.querySelectorAll('button')].find(button=>button.textContent.includes('Ajouter un bien')).click();
    await waitFor(()=>d.querySelector('.editor'));assert.match(d.querySelector('.checks').textContent,/Garage/);
    const input=d.querySelector('input[type="file"]');const files=[new dom.window.File(['1'],'une.jpg',{type:'image/jpeg'}),new dom.window.File(['2'],'deux.jpg',{type:'image/jpeg'})];
    Object.defineProperty(input,'files',{value:files,configurable:true});input.dispatchEvent(new dom.window.Event('change',{bubbles:true}));
    await waitFor(()=>d.querySelector('.cover-button'));d.querySelector('.cover-button').click();
    await waitFor(()=>d.querySelector('.image-editor > div img')?.getAttribute('src')==='blob:deux.jpg');
    assert.equal(d.querySelector('.image-editor > div small').textContent,'Couverture');
    [...d.querySelectorAll('button')].find(button=>button.textContent.includes('Se déconnecter')).click();
    await waitFor(()=>d.querySelector('input[type="email"]'));assert.equal(d.querySelector('.admin-shell'),null);assert.deepEqual(errors,[]);
  } finally {dom.window.close()}
});

test('un compte authentifié non administrateur ne voit pas le tableau de bord',async()=>{
  const {dom,errors}=await openAdmin(false);try {
    login(dom);await waitFor(()=>dom.window.document.body.textContent.includes("n'est pas autorisé"));
    assert.equal(dom.window.document.querySelector('.admin-shell'),null);assert.deepEqual(errors,[]);
  } finally {dom.window.close()}
});
