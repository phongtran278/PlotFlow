import React,{useEffect,useRef,useState} from 'react';
const ROOT='/team-access';
const CONFIG='/configuration/teams';
const projectRoles=['project_admin','designer','viewer'];
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join('');
const initialInvite={email:'',teamRole:'member',projectId:'',projectRole:'viewer'};
const errorCopy={
 access_conflict:['The access list changed. Refresh and review the current permissions before retrying.','Danh sách quyền đã thay đổi. Làm mới và kiểm tra quyền hiện tại trước khi thử lại.'],
 access_not_found:['This team, project or member is unavailable to your account.','Team, dự án hoặc thành viên không còn khả dụng với tài khoản của bạn.'],
 invitation_not_found:['Invitation not found, expired, revoked or not for your verified account.','Lời mời không tồn tại, đã hết hạn, bị hủy hoặc không khớp tài khoản đã xác thực.'],
 invitation_pending:['An active invitation exists for this email. Cancel it before issuing a new one.','Email này đã có lời mời đang chờ. Hủy lời mời cũ trước khi tạo mới.'],
 invitation_conflict:['This invitation is no longer pending or its details changed. Refresh before proceeding.','Lời mời không còn chờ hoặc đã đổi thông tin. Hãy làm mới trước khi tiếp tục.'],
 member_already_active:['This account is already a member. Manage access in the member list.','Tài khoản đã là thành viên. Hãy quản lý quyền trong danh sách thành viên.'],
 owner_required:['Only the platform owner can manage team administrators.','Chỉ chủ nền tảng có thể quản lý quản trị viên team.'],
 self_access_change:['You cannot change your own access here.','Bạn không thể tự thay đổi quyền của mình tại đây.'],
 access_quota:['The team has reached its membership or invitation limit.','Team đã đạt giới hạn thành viên hoặc lời mời.'],
 verified_email_required:['Sign in with a verified email address.','Đăng nhập bằng email đã xác thực.'],
 invalid_invitation:['Check the email, project role and invitation code.','Kiểm tra email, vai trò và mã lời mời.'],
};
export default function TeamAccessStudio({lang,api,configurationEnabled,onJoined,onBusyChange}){
 const vi=lang==='vi',t=(en,v)=>vi?v:en;
 const [teams,setTeams]=useState([]),[team,setTeam]=useState(''),[data,setData]=useState(null),[member,setMember]=useState(''),[tab,setTab]=useState('members');
 const [invite,setInvite]=useState(initialInvite),[attempt,setAttempt]=useState(null),[issued,setIssued]=useState(null),[join,setJoin]=useState('');
 const [grantProject,setGrantProject]=useState(''),[grantRole,setGrantRole]=useState('viewer'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 const lock=useRef(false),live=useRef(true);
 useEffect(()=>{live.current=true;return()=>{live.current=false;}},[]);
 const explain=e=>errorCopy[e.message]?.[vi?1:0]??t('Unable to confirm the request. Refresh before changing access again.','Chưa xác minh được yêu cầu. Hãy làm mới trước khi thay đổi quyền tiếp.');
 const run=async fn=>{if(lock.current)return;lock.current=true;setBusy(true);onBusyChange(true);setError('');setMessage('');try{await fn();}catch(e){if(live.current)setError(explain(e));}finally{lock.current=false;if(live.current)setBusy(false);onBusyChange(false);}};
 const loadTeams=async()=>{if(!configurationEnabled)return;const r=await api(CONFIG);if(live.current)setTeams(r.teams.filter(x=>x.can_create_project));};
 useEffect(()=>{void run(loadTeams);},[configurationEnabled]);
 const refresh=async(tid=team,mid=member)=>{
  if(!tid)return;
  try{const next=await api(ROOT+'/teams/'+tid+(mid?'?member='+encodeURIComponent(mid):''));if(live.current)setData(next);}
  catch(e){setData(null);if(mid&&e.message==='access_not_found'){setMember('');const next=await api(ROOT+'/teams/'+tid);if(live.current)setData(next);}else throw e;}
 };
 const chooseTeam=id=>void run(async()=>{setTeam(id);setData(null);setMember('');setTab('members');setInvite(initialInvite);setAttempt(null);setIssued(null);setGrantProject('');await refresh(id,'');});
 const chooseMember=id=>void run(async()=>{setMember(id);setGrantProject('');setGrantRole('viewer');await refresh(team,id);});
 const mutate=(body,success,after)=>void run(async()=>{
  const reply=await api(ROOT+'/teams/'+team,{method:'POST',version:data.version,body});
  setMessage(success);if(after)after(reply);
  try{await refresh(team,body.action==='revoke_member'?'':member);}catch(e){setError(t('Change acknowledged, but refresh failed. Reload the current access list.','Thay đổi đã được xác nhận, nhưng chưa làm mới được danh sách. Hãy tải lại.'));}
 });
 const setInviteField=(k,v)=>{setInvite(old=>({...old,[k]:v}));setAttempt(null);setIssued(null);};
 const issue=e=>{
  e.preventDefault();if(!data||busy)return;
  const normalized={action:'invite',email:invite.email.trim().toLowerCase(),teamRole:invite.teamRole,projectId:invite.teamRole==='member'?invite.projectId:null,projectRole:invite.teamRole==='member'?invite.projectRole:null};
  const same=attempt&&JSON.stringify(attempt.payload)===JSON.stringify(normalized),code=same?attempt.code:token();
  setAttempt({payload:normalized,code});setIssued(null);
  mutate({...normalized,token:code},t('Invitation created. Share the code privately with the recipient.','Đã tạo lời mời. Chia sẻ mã riêng với người nhận.'),r=>{setIssued({code,expiresAt:r.expires_at});setAttempt(null);setInvite(initialInvite);});
 };
 const revoke=(body,label,after)=>{if(window.confirm(label))mutate(body,t('Access updated.','Đã cập nhật quyền.'),after);};
 const memberRow=data?.members.find(m=>m.id===member),canChange=memberRow&&memberRow.id!==data.actor_id&&(memberRow.role!=='team_admin'||data.can_manage_admins);
 const roleLabel=r=>({team_admin:t('Team administrator','Quản trị team'),member:t('Member','Thành viên'),project_admin:t('Project administrator','Quản trị dự án'),designer:t('Designer (read only)','Thiết kế (chỉ xem)'),viewer:t('Viewer','Chỉ xem')})[r]??r;
 const memberName=id=>data?.members.find(m=>m.id===id)?.email??(id?('#'+id.slice(0,8)):'—');
 const projectName=id=>data?.projects.find(p=>p.id===id)?.name??'—';
 const actionLabel=a=>({invite:t('Invitation issued','Tạo lời mời'),cancel_invite:t('Invitation cancelled','Hủy lời mời'),accept:t('Invitation accepted','Đã tham gia'),change_team_role:t('Team role changed','Đổi quyền team'),revoke_member:t('Membership revoked','Thu hồi thành viên'),set_project_role:t('Project role updated','Cập nhật quyền dự án'),revoke_project_role:t('Project role revoked','Thu hồi quyền dự án')})[a]??a;
 const joinTeam=e=>{e.preventDefault();void run(async()=>{await api(ROOT+'/accept',{method:'POST',body:{token:join.trim()}});setJoin('');setMessage(t('Invitation accepted. Your project access is now available.','Đã nhận lời mời. Bạn có thể truy cập dự án vừa được cấp quyền.'));const me=await onJoined();if(me.configurationEnabled){const r=await api(CONFIG);setTeams(r.teams.filter(x=>x.can_create_project));}});};
 return <div className="team-access">
  <p className="subtitle">{t('Manage access to configuration drafts separately from the editorial CMS.','Quản lý quyền vào cấu hình dự án, độc lập với CMS biên tập nội dung.')}</p>
  {error&&<p role="alert" className="alert">{error}</p>}{message&&<p role="status" className="success">{message}</p>}
  <div className="cfg-layout">
   <section className="panel cfg-sidebar"><h2>{t('Join a team','Tham gia team')}</h2><p className="small">{t('Use the one-time code you received and sign in with the invited email. Access admission is managed separately.','Dùng mã một lần được gửi riêng và đăng nhập đúng email được mời. Quyền đăng nhập hệ thống được quản lý riêng.')}</p>
    <form onSubmit={joinTeam}><label>{t('Invitation code','Mã lời mời')}<input aria-label={t('Invitation code','Mã lời mời')} type="password" autoComplete="off" value={join} onChange={e=>setJoin(e.target.value)} maxLength={64} required pattern="[a-f0-9]{64}" disabled={busy}/></label><button className="primary" disabled={busy||join.trim().length!==64}>{t('Accept invitation','Nhận lời mời')}</button></form>
    {teams.length>0&&<><h2>{t('Manage team','Quản lý team')}</h2><label>{t('Team','Team')}<select aria-label={t('Team','Team')} value={team} onChange={e=>chooseTeam(e.target.value)} disabled={busy}><option value="">{t('Choose team','Chọn team')}</option>{teams.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label></>}
   </section>
   {team&&<section className="panel cfg-detail"><div className="section-head"><h2>{teams.find(x=>x.id===team)?.name}</h2><button disabled={busy} onClick={()=>void run(()=>refresh())}>{t('Refresh access','Làm mới quyền')}</button></div>
    {!data?<p>{t('Load access to manage members.','Tải danh sách quyền để quản lý thành viên.')}</p>:<>
    <div className="access-summary"><div><strong>{data.members.length}</strong><span>{t('Active members','Thành viên')}</span></div><div><strong>{data.invitations.length}</strong><span>{t('Pending invitations','Lời mời đang chờ')}</span></div><div><strong>{data.projects.length}</strong><span>{t('Projects','Dự án')}</span></div></div>
    <div className="cfg-tabs" role="group" aria-label={t('Team access sections','Các mục phân quyền')} >{[['members',t('Members','Thành viên')],['invitations',t('Invitations','Lời mời')],['audit',t('Activity','Hoạt động')]].map(([id,label])=><button key={id} aria-pressed={tab===id} disabled={busy} className={tab===id?'selected':''} onClick={()=>setTab(id)}>{label}</button>)}</div>
    {tab==='members'&&<><label>{t('Select member','Chọn thành viên')}<select aria-label={t('Select member','Chọn thành viên')} value={member} onChange={e=>chooseMember(e.target.value)} disabled={busy}><option value="">{t('Choose member','Chọn thành viên')}</option>{data.members.map(x=><option key={x.id} value={x.id}>{x.email??'#'+x.id.slice(0,8)} · {roleLabel(x.role)}{x.id===data.actor_id?' · '+t('You','Bạn'):''}</option>)}</select></label>
      {memberRow&&<div className="cfg-box"><div className="section-head"><div><h3>{memberName(member)}</h3><span className="small">{roleLabel(memberRow.role)}</span></div>{canChange&&<button disabled={busy} onClick={()=>revoke({action:'revoke_member',memberId:member},t('Revoke membership and all project access?','Thu hồi thành viên và toàn bộ quyền dự án?'),()=>setMember(''))}>{t('Revoke membership','Thu hồi thành viên')}</button>}</div>
       {canChange&&data.can_manage_admins&&<button disabled={busy} onClick={()=>revoke({action:'change_team_role',memberId:member,role:memberRow.role==='team_admin'?'member':'team_admin'},t('Change team role? Existing project grants will be revoked.','Đổi vai trò team? Các quyền dự án hiện có sẽ bị thu hồi.'))}>{memberRow.role==='team_admin'?t('Change to member','Đổi thành thành viên'):t('Make team admin','Đặt làm quản trị team')}</button>}
       {memberRow.role==='team_admin'?<p>{t('Team administrators can configure all projects in this team.','Quản trị viên team có thể cấu hình mọi dự án trong team này.')}</p>:<><h3>{t('Project access','Quyền theo dự án')}</h3>{!data.grants.length&&<p className="small">{t('No project grants.','Chưa được cấp quyền dự án.')}</p>}{data.grants.map(g=><div className="access-row" key={g.project_id}><div><strong>{projectName(g.project_id)}</strong><span>{roleLabel(g.role)}</span></div>{canChange&&<button disabled={busy} onClick={()=>revoke({action:'revoke_project_role',memberId:member,projectId:g.project_id},t('Remove access to this project?','Thu hồi quyền vào dự án này?'))}>{t('Remove','Thu hồi')}</button>}</div>)}
       {canChange&&<form onSubmit={e=>{e.preventDefault();mutate({action:'set_project_role',memberId:member,projectId:grantProject,role:grantRole},t('Project access updated.','Đã cập nhật quyền dự án.'));}}><div className="cfg-line"><label>{t('Project','Dự án')}<select aria-label={t('Project','Dự án')} required value={grantProject} onChange={e=>setGrantProject(e.target.value)} disabled={busy}><option value="">{t('Choose project','Chọn dự án')}</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}</select></label><label>{t('Project role','Vai trò dự án')}<select aria-label={t('Project role','Vai trò dự án')} value={grantRole} onChange={e=>setGrantRole(e.target.value)} disabled={busy}>{projectRoles.map(r=><option key={r} value={r}>{roleLabel(r)}</option>)}</select></label><button className="primary" disabled={busy||!grantProject}>{t('Set project access','Cấp/cập nhật quyền')}</button></div></form>}</>}
      </div>}
    </>}
    {tab==='invitations'&&<><h3>{t('Invite a teammate','Mời thành viên')}</h3><form onSubmit={issue}><div className="cfg-line"><label>{t('Email','Email')}<input aria-label="Email" type="email" required maxLength={254} value={invite.email} onChange={e=>setInviteField('email',e.target.value)} disabled={busy}/></label><label>{t('Team role','Vai trò team')}<select aria-label={t('Team role','Vai trò team')} value={invite.teamRole} onChange={e=>setInviteField('teamRole',e.target.value)} disabled={busy}><option value="member">{roleLabel('member')}</option>{data.can_manage_admins&&<option value="team_admin">{roleLabel('team_admin')}</option>}</select></label></div>{invite.teamRole==='member'&&<div className="cfg-line"><label>{t('Project','Dự án')}<select aria-label={t('Project','Dự án')} required value={invite.projectId} onChange={e=>setInviteField('projectId',e.target.value)} disabled={busy}><option value="">{t('Choose project','Chọn dự án')}</option>{data.projects.map(p=><option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}</select></label><label>{t('Project role','Vai trò dự án')}<select aria-label={t('Project role','Vai trò dự án')} value={invite.projectRole} onChange={e=>setInviteField('projectRole',e.target.value)} disabled={busy}>{projectRoles.map(r=><option key={r} value={r}>{roleLabel(r)}</option>)}</select></label></div>}<button className="primary" disabled={busy||!invite.email||(invite.teamRole==='member'&&!invite.projectId)}>{t('Create invitation (72h)','Tạo lời mời (72 giờ)')}</button></form>
      {issued&&<div className="cfg-box"><h3>{t('One-time code','Mã một lần')}</h3><label>{t('Share privately; not displayed again after leaving.','Chia sẻ riêng; mã không hiển thị lại sau khi rời trang.')}<input aria-label={t('Share privately; not displayed again after leaving.','Chia sẻ riêng; mã không hiển thị lại sau khi rời trang.')} readOnly value={issued.code} onFocus={e=>e.target.select()}/></label><p className="small">{t('Expires','Hết hạn')}: {new Date(issued.expiresAt).toLocaleString()}</p><button disabled={busy} onClick={async()=>{try{await navigator.clipboard.writeText(issued.code);setMessage(t('Code copied.','Đã sao chép mã.'));}catch{setMessage(t('Select and copy the code manually.','Chọn và sao chép mã thủ công.'));}}}>{t('Copy code','Sao chép mã')}</button></div>}
      <h3>{t('Pending invitations','Lời mời đang chờ')}</h3>{!data.invitations.length&&<p className="small">{t('No pending invitations.','Không có lời mời đang chờ.')}</p>}{data.invitations.map(i=><div className="access-row" key={i.id}><div><strong>{i.email}</strong><span>{roleLabel(i.project_role??i.team_role)}{i.project_id?' · '+projectName(i.project_id):''} · {new Date(i.expires_at).toLocaleString()}</span></div>{(i.team_role!=='team_admin'||data.can_manage_admins)&&<button disabled={busy} onClick={()=>revoke({action:'cancel_invite',invitationId:i.id},t('Cancel this invitation?','Hủy lời mời này?'),()=>setIssued(null))}>{t('Cancel','Hủy')}</button>}</div>)}
    </>}
    {tab==='audit'&&<><h3>{t('Recent access activity (up to 100)','Hoạt động phân quyền gần đây (tối đa 100)')}</h3>{!data.audit.length&&<p className="small">{t('No access changes yet.','Chưa có thay đổi quyền.')}</p>}{data.audit.map(e=><div className="access-row" key={e.id}><div><strong>{actionLabel(e.action)}</strong><span>{t('By','Bởi')} {memberName(e.actor_id)}{e.member_id?' · '+memberName(e.member_id):''}{e.project_id?' · '+projectName(e.project_id):''}</span>{(e.previous_role||e.next_role)&&<span>{roleLabel(e.previous_role)??'—'} → {roleLabel(e.next_role)??'—'}</span>}</div><span>{new Date(e.created_at).toLocaleString()}</span></div>)}</>}
    </>}
   </section>}
  </div>
 </div>;
}
