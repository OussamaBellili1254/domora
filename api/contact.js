// Notification transactionnelle. La destination est toujours l'adresse publique
// des paramètres Supabase, jamais une adresse fournie par le visiteur.
const emailPattern = /^[^\s@\r\n]+@[^\s@\r\n]+\.[^\s@\r\n]+$/;

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({error:'Méthode non autorisée.'});
  const {RESEND_API_KEY, CONTACT_FROM_EMAIL, VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY} = process.env;
  if (!RESEND_API_KEY || !CONTACT_FROM_EMAIL || !VITE_SUPABASE_URL || !VITE_SUPABASE_ANON_KEY) {
    return res.status(503).json({error:'Notification indisponible.'});
  }
  const input = req.body;
  if (!input || typeof input !== 'object' || Array.isArray(input)) return res.status(400).json({error:'Message invalide.'});
  const {name, telephone, email, message} = input;
  if (typeof name !== 'string' || !name.trim() || name.length > 120 || /[\r\n]/.test(name) ||
      typeof telephone !== 'string' || !telephone.trim() || telephone.length > 40 || /[\r\n]/.test(telephone) ||
      typeof email !== 'string' || email.length > 254 || !emailPattern.test(email) ||
      typeof message !== 'string' || !message.trim() || message.length > 5000) {
    return res.status(400).json({error:'Message invalide.'});
  }
  try {
    const query = new URL('/rest/v1/agency_settings', VITE_SUPABASE_URL);
    query.search = 'select=email&id=eq.1&limit=1';
    const settings = await fetch(query, {headers:{apikey:VITE_SUPABASE_ANON_KEY, Authorization:`Bearer ${VITE_SUPABASE_ANON_KEY}`}});
    if (!settings.ok) throw Error('Paramètres indisponibles');
    const [agency] = await settings.json();
    if (!agency || !emailPattern.test(agency.email || '')) throw Error('Adresse agence invalide');
    const sent = await fetch('https://api.resend.com/emails', {
      method:'POST', headers:{Authorization:`Bearer ${RESEND_API_KEY}`,'Content-Type':'application/json'},
      body:JSON.stringify({from:CONTACT_FROM_EMAIL,to:[agency.email],reply_to:email,subject:'Nouveau message depuis le site DOMORA',text:`Nom : ${name}\nTéléphone : ${telephone}\nE-mail : ${email}\n\n${message}`})
    });
    if (!sent.ok) throw Error('Envoi indisponible');
    return res.status(200).json({sent:true});
  } catch {
    return res.status(503).json({error:'Notification indisponible.'});
  }
}
