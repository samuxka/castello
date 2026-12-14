import React,{useEffect,useState} from 'react';
import {client,Member,MemberContext,rpc} from '../lib/access';
import {supabase,invalidateCache} from '../lib/supabase';
import {isMemberContextUnavailable} from '../lib/memberContext';
import {MemberDashboard} from './MemberDashboard';
import { InvitationPage } from './InvitationPage';
import { LanguageProvider, useLanguage } from '../context/LanguageContext';
import { DialogProvider } from '../context/DialogContext';
import './access.css';

const inviteKey='castello_pending_invitation';
const passwordRecoveryLink=new URLSearchParams(location.hash.slice(1)).get('type')==='recovery';
function getInvite() {
  const token=new URLSearchParams(location.hash.slice(1)).get('convite');
  if(token && /^[\w-]{43}$/.test(token)){
    sessionStorage.setItem(inviteKey,token);
    history.replaceState(null,'','/convite');
  }
  return sessionStorage.getItem(inviteKey);
}
function exitInvitation() {
  sessionStorage.removeItem(inviteKey);
  location.replace('/');
}

export function AccessGate({children}:{children:React.ReactNode}){
  const { t } = useLanguage();
  const [token]=useState(getInvite),[member,setMember]=useState<Member|null>(null),[ready,setReady]=useState(false),[error,setError]=useState('');
  const [recovery,setRecovery]=useState(passwordRecoveryLink);
  const isPublic=recovery||!!new URLSearchParams(location.search).get('obra')||['/termos','/privacidade','/termos-de-servico','/politica-de-privacidade','/redefinir-senha','/recuperar-senha'].includes(location.pathname);
  useEffect(()=>{
    const listener=supabase?.auth.onAuthStateChange(event=>{
      if(event==='PASSWORD_RECOVERY'){
        if(location.pathname!=='/redefinir-senha')history.replaceState(null,'','/redefinir-senha');
        setRecovery(true);
      }
    });
    return ()=>listener?.data.subscription.unsubscribe();
  },[]);
  useEffect(()=>{
    if(!supabase || isPublic || token){setReady(true);return}
    let active=true, generation=0,previous='';
    async function refresh(){
      const seq=++generation;
      try{
        const {data:{session},error}=await client().auth.getSession();if(error)throw error;
        let next: Member | null = null;
        if (session) {
          const membership = await client().rpc('member_context');
          if (membership.error && !isMemberContextUnavailable(membership.error)) {
            throw membership.error;
          }
          next = membership.data as Member | null;
        }
        if(!active||seq!==generation)return;
        const key=JSON.stringify([session?.user.id,next]);
        if(previous!==key){invalidateCache();previous=key;setMember(next)}
        setError('');setReady(true);
      }catch(e){if(active && seq===generation){previous='';setError((e as Error).message);setReady(true);setMember(null)}}
    }
    const sub=supabase.auth.onAuthStateChange(()=>{setTimeout(()=>{if(active)void refresh()},0)});
    const timer=setInterval(refresh,15000);window.addEventListener('focus',refresh);
    void refresh();return ()=>{active=false;sub.data.subscription.unsubscribe();clearInterval(timer);window.removeEventListener('focus',refresh)};
  },[isPublic,token]);
  if(isPublic)return <DialogProvider>{children}</DialogProvider>;
  if (token && supabase) return <InvitationPage token={token} onExit={exitInvitation}/>;
  if (location.pathname === '/convite') return <InvitationPage token={null} onExit={exitInvitation}/>;
  if(!ready)return <p role="status">{t("Verificando acesso…")}</p>;
  if(error || (member && (!member.active || member.role==='funcionario')))return <main className="access-panel access-login"><p>{error||'Painel indisponível para este perfil.'}</p><button onClick={()=>client().auth.signOut()}>{t("Sair")}</button></main>;
  return <MemberContext.Provider value={member}>
    {member ? <LanguageProvider key={member.id} profileId={member.id}><DialogProvider>{member.role==='administrativo'
    ? <MemberDashboard key={member.id+JSON.stringify(member.permissions)} member={member}/>
    : children}</DialogProvider></LanguageProvider> : <DialogProvider>{children}</DialogProvider>}
  </MemberContext.Provider>;
}
