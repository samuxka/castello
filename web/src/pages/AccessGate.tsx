import React,{useEffect,useState} from 'react';
import {client,Member,MemberContext,rpc} from '../lib/access';
import {supabase,invalidateCache} from '../lib/supabase';
import {isMemberContextUnavailable} from '../lib/memberContext';
import {TurnstileWidget} from '../components/TurnstileWidget';
import { PasswordStrength } from '../components/PasswordStrength';
import { meetsPasswordRequirements, PASSWORD_REQUIREMENTS_MESSAGE } from '../lib/passwordPolicy';
import {verifyTurnstileToken} from '../lib/turnstile';
import {EMAIL_CONFIRMATION_CODE_LENGTH,isEmailConfirmationCode} from '../lib/validation';
import {MemberDashboard} from './MemberDashboard';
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
function Invitation({token}:{token:string}) {
  const { t } = useLanguage();
  const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[signup,setSignup]=useState(false);
  const [challenge,setChallenge]=useState(''),[reset,setReset]=useState(0),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
  const [identity,setIdentity]=useState(''),[pendingCode,setPendingCode]=useState(false),[code,setCode]=useState('');
  useEffect(()=>{const auth=client().auth.onAuthStateChange((_e,s)=>setIdentity(s?.user.email||''));return ()=>auth.data.subscription.unsubscribe()},[]);
  async function submit(e:React.FormEvent){
    e.preventDefault();setBusy(true);setMessage('');
    try{
      if(identity) {
        await rpc('accept_invitation',{p_token:token});
        sessionStorage.removeItem(inviteKey);location.replace('/');return;
      }
      if(pendingCode){
        if(!isEmailConfirmationCode(code)){
          setMessage(t('Introduza o código de verificação de 6 dígitos enviado para o seu e-mail.'));
          return;
        }
        const result=await client().auth.verifyOtp({email,token:code,type:'email'});
        if(result.error)throw result.error;
        setPendingCode(false);return;
      }
      if(signup && !meetsPasswordRequirements(password)){
        setMessage(t(PASSWORD_REQUIREMENTS_MESSAGE));return;
      }
      await verifyTurnstileToken(challenge,signup?'signup':'login');
      const auth=client().auth;
      const result=signup?await auth.signUp({email,password,options:{emailRedirectTo:location.origin+'/convite'}}):await auth.signInWithPassword({email,password});
      if(result.error)throw result.error;
      if(!result.data.session){setPendingCode(true);setMessage('Introduza o código recebido ou confirme pelo link e volte ao convite.');}
    }catch(error){setMessage((error as Error).message)}finally{setBusy(false);setReset(n=>n+1)}
  }
  return <main className="access-panel access-login"><h1>{t("Convite para o Castello")}</h1><form onSubmit={submit}>
    {identity?<><p>Você está conectado como {identity}.</p><button type="button" onClick={()=>client().auth.signOut()}>{t("Trocar de conta")}</button></>:
    pendingCode?<label>{t('Código de 6 dígitos enviado a {email}', {email})}<input type="text" required inputMode="numeric" autoComplete="one-time-code" maxLength={EMAIL_CONFIRMATION_CODE_LENGTH} value={code} onChange={e=>setCode(e.target.value.replace(/[^0-9]/g, ''))}/></label>:
    <><label>{t("E-mail convidado")}<input type="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>
    <label>{t("Senha")}<input type="password" required autoComplete={signup?'new-password':'current-password'}
      aria-describedby={signup?'invitation-password-strength':undefined} value={password} onChange={e=>setPassword(e.target.value)}/></label>
    {signup && <PasswordStrength id="invitation-password-strength" password={password}/>}
    <TurnstileWidget key={String(signup)} action={signup?'signup':'login'} onTokenChange={setChallenge} resetSignal={reset}/>
    <button type="button" onClick={()=>{setSignup(!signup);setChallenge('')}}>{signup?t("Já tenho conta"):t("Criar minha conta")}</button></>}
    <button disabled={busy || (!identity && pendingCode && !isEmailConfirmationCode(code))}>{identity?t("Aceitar convite"):pendingCode?t("Confirmar e-mail"):signup?t("Cadastrar"):t("Entrar")}</button>
    <span role="status">{message}</span></form>
    <button onClick={()=>{sessionStorage.removeItem(inviteKey);location.replace('/')}}>{t("Sair do convite")}</button></main>;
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
  if(token && supabase)return <Invitation token={token}/>;
  if(location.pathname==='/convite')return <main className="access-panel access-login"><h1>{t("Concluir convite")}</h1><p>{t("Abra o link original enviado pela sua empresa para aceitar o convite.")}</p></main>;
  if(!ready)return <p role="status">{t("Verificando acesso…")}</p>;
  if(error || (member && (!member.active || member.role==='funcionario')))return <main className="access-panel access-login"><p>{error||'Painel indisponível para este perfil.'}</p><button onClick={()=>client().auth.signOut()}>{t("Sair")}</button></main>;
  return <MemberContext.Provider value={member}>
    {member ? <LanguageProvider key={member.id} profileId={member.id}><DialogProvider>{member.role==='administrativo'
    ? <MemberDashboard key={member.id+JSON.stringify(member.permissions)} member={member}/>
    : children}</DialogProvider></LanguageProvider> : <DialogProvider>{children}</DialogProvider>}
  </MemberContext.Provider>;
}
