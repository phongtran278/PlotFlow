// Staging-only API; identity claims come from verified Access, never the body.
import {CmsError} from './api.js';
const fail=(status,code)=>{throw new CmsError(status,code);};
const ROOT='/v1/cms/admin/team-access';
const ID='[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}';
const uuid=v=>typeof v==='string'&&new RegExp('^'+ID+'$').test(v);
const TEAM=new RegExp('^'+ROOT+'/teams/('+ID+')$');
export const teamAccessRoute=path=>path===ROOT+'/accept'?{accept:true}:TEAM.test(path)?{team:TEAM.exec(path)[1]}:null;
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const roles=['project_admin','designer','viewer'],teamRoles=['team_admin','member'];
export const normalizeEmail=v=>typeof v==='string'&&v.trim().length<=254&&!/[\u0000-\u001f\u007f]/.test(v)&&/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.trim())?v.trim().toLowerCase():null;
const validToken=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
export async function tokenHash(token){
 if(!validToken(token))fail(422,'invalid_invitation');
 return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(token))),b=>b.toString(16).padStart(2,'0')).join('');
}
export async function accessMutation(body){
 if(!body||typeof body!=='object'||Array.isArray(body))fail(422,'invalid_access');
 const {action}=body;
 if(action==='invite'){
  if(!exact(body,['action','email','token','teamRole','projectId','projectRole'])||!normalizeEmail(body.email)||!teamRoles.includes(body.teamRole)
    ||(body.teamRole==='member'?(!uuid(body.projectId)||!roles.includes(body.projectRole)):(body.projectId!==null||body.projectRole!==null)))fail(422,'invalid_invitation');
  return {action,payload:{email:normalizeEmail(body.email),hash:await tokenHash(body.token),teamRole:body.teamRole,projectId:body.projectId,projectRole:body.projectRole}};
 }
 if(action==='cancel_invite'&&exact(body,['action','invitationId'])&&uuid(body.invitationId))return {action,payload:{invitationId:body.invitationId}};
 if(action==='revoke_member'&&exact(body,['action','memberId'])&&uuid(body.memberId))return {action,payload:{memberId:body.memberId}};
 if(action==='change_team_role'&&exact(body,['action','memberId','role'])&&uuid(body.memberId)&&teamRoles.includes(body.role))return {action,payload:{memberId:body.memberId,role:body.role}};
 if(action==='set_project_role'&&exact(body,['action','memberId','projectId','role'])&&uuid(body.memberId)&&uuid(body.projectId)&&roles.includes(body.role))return {action,payload:{memberId:body.memberId,projectId:body.projectId,role:body.role}};
 if(action==='revoke_project_role'&&exact(body,['action','memberId','projectId'])&&uuid(body.memberId)&&uuid(body.projectId))return {action,payload:{memberId:body.memberId,projectId:body.projectId}};
 fail(422,'invalid_access');
}
export async function handleTeamAccess({request,match,repo,actor,email,reply,readJson,revision,allowedMethod}){
 const params=new URL(request.url).searchParams;
 if(match.accept){
  allowedMethod(request,['POST']);const d=await readJson(request);
  if(params.size||!exact(d,['token']))fail(422,'invalid_invitation');
  const verifiedEmail=normalizeEmail(email);
  if(!verifiedEmail)fail(403,'verified_email_required');
  return reply(await repo.teamAccessAccept(actor,verifiedEmail,await tokenHash(d.token)));
 }
 allowedMethod(request,['GET','POST']);
 if(request.method==='GET'){
  const member=params.get('member');
  if(params.size>1||(params.size===1&&!uuid(member)))fail(422,'invalid_access');
  return reply(await repo.teamAccessList(actor,match.team,member));
 }
 if(params.size)fail(422,'invalid_access');
 const expected=revision(request),{action,payload}=await accessMutation(await readJson(request));
 return reply(await repo.teamAccessMutate(actor,match.team,expected,action,payload));
}
