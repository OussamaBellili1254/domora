grant usage on schema public to anon, authenticated;
grant select on public.properties, public.property_images, public.agency_settings to anon, authenticated;
grant insert on public.contact_messages to anon, authenticated;
grant select on public.admin_users, public.contact_messages to authenticated;
grant insert, update, delete on public.properties, public.property_images, public.agency_settings to authenticated;
