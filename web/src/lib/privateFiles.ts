import { supabase } from './supabase';
const bucket='castello-private';
const marker='/storage/v1/object/authenticated/'+bucket+'/';
export async function uploadPrivateFile(input:string,kind:'medical'|'receipts') {
  if(!supabase)throw new Error('Supabase indisponível.');
  const {data:member,error}=await supabase.rpc('member_context');
  if(error||!member?.active)throw new Error('Sessão indisponível.');
  const file=await fetch(input);
  const mime=(file.headers.get('content-type')||'image/jpeg').split(';')[0];
  const extension:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf'};
  if(!extension[mime])throw new Error('Formato de arquivo não permitido.');
  const body=await file.arrayBuffer();
  const path=[member.company_id,kind,member.id,Date.now()+'-'+Math.random().toString(36).slice(2)+'.'+extension[mime]].join('/');
  const upload=await supabase.storage.from(bucket).upload(path,body,{contentType:mime,upsert:false});
  if(upload.error)throw upload.error;
  const url=new URL(supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl);
  return url.origin+marker+path;
}
export async function resolvePrivateFile(reference:string){
  const pos=reference.indexOf(marker);
  if(pos<0)return reference;
  if(!supabase)throw new Error('Sessão indisponível.');
  const {data,error}=await supabase.storage.from(bucket).createSignedUrl(reference.slice(pos+marker.length),60);
  if(error)throw error;
  return data.signedUrl;
}
