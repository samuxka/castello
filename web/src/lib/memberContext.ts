export function isMemberContextUnavailable(error: { code?: string; message: string } | null): boolean {
  return error?.code === 'PGRST202' && error.message.includes('public.member_context');
}
