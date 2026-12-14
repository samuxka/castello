import { createContext, useContext } from 'react';
import { supabase } from './supabase';

export type Member = {
  id:string; company_id:string; company_name:string; name:string; email:string; phone:string|null;
  role:'patrao'|'funcionario'|'administrativo'; role_name:string|null; active:boolean; permissions:string[];
};
export type AccessModule = {
  module: string; label: string; fields: string[]; editable: string[]; operations: string[];
  creatable?: string[]; required?: string[];
};
export function permissionChecks(member: Member) {
  const hasPermission=(code:string)=>member.active && (member.role==='patrao' || member.permissions.includes(code));
  return {hasPermission,hasAnyPermission:(codes:string[])=>codes.some(hasPermission),hasAllPermissions:(codes:string[])=>codes.every(hasPermission)};
}
export const MemberContext=createContext<Member|null>(null);
export function useMember(){return useContext(MemberContext)}
export function client() {
  if (!supabase) throw new Error('Supabase indisponível.');
  return supabase;
}
export async function rpc<T>(name:string, args:Record<string,unknown>={}) {
  const {data,error}=await client().rpc(name,args);
  if(error) throw new Error(error.message);
  return data as T;
}
export const operations: Record<string,string>={read:'Visualizar',create:'Criar',update:'Editar',delete:'Excluir',approve:'Aprovar',
 reject:'Rejeitar',export:'Exportar',manage:'Gerenciar',view_salary:'Ver salários',view_costs:'Ver custos',view_medical:'Ver dados médicos',register_payment:'Registrar pagamento'};
export const fieldLabels:Record<string,string>={id:'Identificador',full_name:'Nome',email:'E-mail',job_title:'Cargo profissional',phone:'Telefone',
 admission_date:'Admissão',name:'Nome',address:'Endereço',status:'Estado',start_date:'Início',expected_end_date:'Previsão de conclusão',
 title:'Título',site_id:'ID da obra',employee_id:'ID do funcionário',vehicle_id:'ID da viatura',priority:'Prioridade',due_date:'Vencimento',
 amount:'Valor',paid_amount:'Valor pago',type:'Tipo',category:'Categoria',work_date:'Data',recorded_at:'Horário',entry_type:'Marcação',
 role_id:'Cargo',department_id:'Departamento',content:'Mensagem',created_at:'Criado em',hourly_rate:'Valor por hora',budget:'Orçamento',
 date:'Data',quantity:'Quantidade',description:'Descrição',event_date:'Data do evento',reason:'Motivo'};
export const label=(key:string)=>fieldLabels[key]||key.replace(/_/g,' ');
export async function sendInvitation(data: Record<string, unknown>) {
  const { data: { session } } = await client().auth.getSession();
  if (!session) throw new Error('Entre novamente para enviar o convite.');

  const response = await fetch('/api/invite-member', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.access_token },
    body: JSON.stringify(data),
  });
  const result: { id?: unknown; error?: unknown } | null = await response.json().catch(() => null);
  if (response.ok && typeof result?.id === 'string') return;

  const message = typeof result?.error === 'string' ? result.error : 'O serviço de convites está indisponível. Tente novamente.';
  throw new Error(message);
}
