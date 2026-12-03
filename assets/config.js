/* Conexión con la base de datos en la nube (Supabase).
   - Con estos dos datos llenos, todos los usuarios y dispositivos comparten la misma información.
   - Si se dejan vacíos, la página funciona en modo local (los datos se quedan en cada navegador).
   Usa SOLO la llave pública "anon" o "publishable". Nunca pongas aquí la llave "service_role" o "secret". */
window.NEXOTEC_CONFIG = {
  supabaseUrl: 'https://wtybfyqvbtwssmhenvof.supabase.co',
  supabaseKey: 'sb_publishable_oETbjUs_LKq7VGauqcYO-A_nt0LTmYl',
  bucket: 'documentos'
};
