import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import rootHandler from '../../api/invite-member.js';
import handler from '../../web/api/invite-member.js';

const req={method:'POST',headers:{authorization:'Bearer test-user'},body:{name:'Maria',email:'maria@test.invalid',role_id:'role'}};
function response(){
  return {code:200,body:null,setHeader(){},status(code){this.code=code;return this},end(){return this},json(body){this.body=body;return this}};
}
const settings={SUPABASE_URL:'https://test.invalid',SUPABASE_ANON_KEY:'test-public',RESEND_API_KEY:'test-mail',
 INVITATION_FROM:'Castello <test@test.invalid>',APP_ORIGIN:'https://castello.test.invalid'};
test('Convites HTTP e contrato com o provedor de e-mail',async t=>{
  assert.equal(handler,rootHandler);
  Object.assign(process.env,settings);
  await t.test('Exige autenticação antes de emitir',async()=>{
    const res=response();await handler({...req,headers:{}},res);assert.equal(res.code,401);
    assert.equal(typeof res.body.error,'string');
  });
  await t.test('Banco recebe hash e e-mail recebe o token correspondente',async t=>{
    let digest,delivery;
    t.mock.method(globalThis,'fetch',async(url,options)=>{
      const body=JSON.parse(options.body);
      if(url===settings.SUPABASE_URL+'/rest/v1/rpc/issue_invitation'){
        assert.equal(options.headers.Authorization,req.headers.authorization);
        assert.equal(body.p_email,req.body.email);digest=body.p_hash;return Response.json('invitation-id');
      }
      assert.equal(url,'https://api.resend.com/emails');delivery=body;return Response.json({id:'message'});
    });
    const res=response();await handler({...req,body:{...req.body,name:'Maria <&>'}},res);assert.equal(res.code,201);
    assert.deepEqual(delivery.to,[req.body.email]);
    const link=new URL(delivery.text.split('\n').at(-1));
    assert.ok(delivery.html.includes('href="' + link.href + '"'));
    assert.match(delivery.html,/Aceitar convite/);
    assert.match(delivery.html,/Maria &lt;&amp;&gt;/);
    assert.doesNotMatch(delivery.html,/Maria <&>/);
    assert.equal(link.origin,settings.APP_ORIGIN);assert.equal(link.pathname,'/convite');
    const token=new URLSearchParams(link.hash.slice(1)).get('convite');
    assert.equal(createHash('sha256').update(token).digest('hex'),digest);assert.deepEqual(res.body,{id:'invitation-id'});
  });
  await t.test('Recusa do banco impede envio',async t=>{
    const f=t.mock.method(globalThis,'fetch',async()=>new Response(null,{status:403}));
    const res=response();await handler(req,res);assert.equal(res.code,403);assert.equal(f.mock.callCount(),1);
  });
  await t.test('Recusa de entrega revoga o convite emitido',async t=>{
    const calls=[];
    t.mock.method(globalThis,'fetch',async(url,opts)=>{
      calls.push([url,JSON.parse(opts.body)]);if(calls.length===1)return Response.json('id');
      return new Response(null,{status:calls.length===2?502:204});
    });
    const res=response();await handler(req,res);assert.equal(res.code,502);
    assert.deepEqual(calls[2][1],{p_action:'invitation.revoke',p_data:{id:'id'}});
  });
});
