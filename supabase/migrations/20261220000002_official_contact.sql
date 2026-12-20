-- Coordonnées officielles initiales ; les modifications ultérieures restent
-- possibles depuis Paramètres dans l'administration.
update public.agency_settings
set agency_name = 'DOMORA', telephone = '+216 50 767 571',
    whatsapp = '+216 50 767 571', email = 'domora117@gmail.com',
    address = 'Tunis, Tunisie'
where id = 1;
