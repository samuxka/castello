# Domínios do Castello

## Distribuição

| Domínio | Aplicação |
| --- | --- |
| `erpcastle.com` | Landing pública deste repositório |
| `app.erpcastle.com` | Sistema web deste repositório |
| `admin.erpcastle.com` | Superadmin do repositório privado `castello-superadmin` |
| `www.erpcastle.com` | Alias da landing |

O mesmo deployment web atende a landing e o sistema conforme o hostname. A raiz de localhost abre o sistema e `/landing` abre a apresentação. Links antigos do domínio principal para convites, recuperação e portal são encaminhados ao domínio do sistema, preservando caminho, parâmetros e fragmento.

## Publicação

1. No projeto Vercel deste repositório, associe `erpcastle.com`, `www.erpcastle.com` e `app.erpcastle.com`. Configure os registros DNS indicados pela Vercel e aguarde a emissão dos certificados.
No projeto web, deixe `erpcastle.com` sem redirecionamento. Configure `www.erpcastle.com` para redirecionar a `erpcastle.com` após publicar a landing. Ambos os hosts também conseguem renderizá-la.
2. Associe `admin.erpcastle.com` ao projeto Vercel do superadmin. Preserve a configuração e as proteções próprias desse projeto.
3. No Supabase Auth, defina Site URL como `https://app.erpcastle.com` e inclua as URLs de redirecionamento necessárias, incluindo `https://app.erpcastle.com`, `https://app.erpcastle.com/convite` e `https://app.erpcastle.com/redefinir-senha`. Mantenha URLs antigas enquanto houver links válidos em circulação.
4. Configure `APP_ORIGIN=https://app.erpcastle.com` no servidor de convites. Confira as credenciais do Supabase, Resend e Cloudflare no projeto web.
  5. Adicione `app.erpcastle.com` aos hostnames permitidos no widget Turnstile. Se usar `TURNSTILE_HOSTNAMES` ou `ALLOWED_ORIGINS`, inclua o novo hostname ou origem conforme a variável.
6. No app móvel, a API padrão aponta para `https://app.erpcastle.com`. Atualize `EXPO_PUBLIC_API_URL` se houver uma configuração explícita.

Valide acesso aos três domínios, login, cadastro, OAuth, recuperação de senha, convite e portal público após a publicação. DNS e configurações dos serviços externos precisam ser aplicados nos respectivos painéis.
