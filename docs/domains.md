# Domínios do Castello

| Domínio | Projeto | Diretório raiz |
| --- | --- | --- |
| `erpcastle.com` | Landing pública | `landing` |
| `www.erpcastle.com` | Alias da landing | `landing` |
| `app.erpcastle.com` | Painel web e API | Projeto Castello existente |
| `admin.erpcastle.com` | Superadmin | Repositório `castello-superadmin` |

## Desenvolvimento local

Em terminais separados, rode `npm --prefix landing ci` e `npm run landing` para a landing ou `npm --prefix web ci` e `npm run web` para o painel. As portas padrão são 5174 e 5173, respectivamente. Se o painel estiver em outra origem, configure `VITE_APP_ORIGIN` em `landing/.env.local`.

## Publicação na Vercel

1. Crie um projeto Vercel para a landing usando o mesmo repositório Git e `landing` como **Root Directory**. O build Vite gera `dist`. O preview permite revisar a página antes de transferir os domínios.
2. Confirme que `app.erpcastle.com` está ligado ao projeto existente e que o painel e suas rotas `/api` funcionam. Preserve o diretório raiz e as variáveis de ambiente que esse projeto já usa.
3. No projeto da landing, associe `erpcastle.com` e `www.erpcastle.com`. Se já estiverem no projeto do painel, mova os dois domínios após o preview estar validado. Deixe `erpcastle.com` sem redirecionamento e, se quiser manter um endereço canônico, configure `www.erpcastle.com` para redirecionar ao domínio principal. Remova a regra inversa antes de ativar esse redirecionamento.
4. Mantenha `admin.erpcastle.com` no projeto do superadmin.

A landing encaminha links antigos de convites, recuperação e portal ao painel, preservando o caminho, os parâmetros e o fragmento. O link legado `/superadmin` encaminha ao domínio administrativo.

## Integrações do painel

- No Supabase Auth, use `https://app.erpcastle.com` como Site URL e permita o retorno para a raiz, `/convite` e `/redefinir-senha`.
- Use `APP_ORIGIN=https://app.erpcastle.com` no servidor que envia convites.
- Inclua `app.erpcastle.com` nos hostnames permitidos no Turnstile e em configurações explícitas de `TURNSTILE_HOSTNAMES` ou `ALLOWED_ORIGINS`.
- O app móvel usa `https://app.erpcastle.com` como API padrão. Revise `EXPO_PUBLIC_API_URL` se houver uma configuração explícita.
