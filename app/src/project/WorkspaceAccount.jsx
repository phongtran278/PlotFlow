import { useEffect, useId, useRef, useState } from "react";
import { getLanguage, setLanguage, t } from "../i18n/language.js";
import { prepareWorkspaceLogout } from "./CloudProjectState.js";
import ReleaseReview from "./ReleaseReview.jsx";
import ArtworkProfile from "./ArtworkProfile.jsx";
import { canUseWorkspaceRecords, readWorkspaceRecord, salesPath, workspaceProjectId, writeWorkspaceRecord } from "./WorkspaceRecords.js";
import "./WorkspaceRecords.css";
import "./WorkspaceAccount.css";

const avatarOptions = [
  ["initials", "Initials"],
  ["sphere", "Mint portrait"],
  ["rings", "Lilac portrait"],
  ["tiles", "Amber portrait"],
];
const roleLabels = { admin: "Admin", editor: "Editor", viewer: "Viewer", sales: "Sales", revoked: "Access revoked" };
const signOutLink = "/cdn-cgi/access/logout";
const initials = name => name?.trim().split(/\s+/).slice(0, 2).map(word => [...word][0]).join("").toLocaleUpperCase() || "•";

function Avatar({ name, avatar = "initials" }) {
  return <span className={`pf-account-avatar pf-account-avatar--${avatar}`} aria-hidden="true">
    {avatar === "initials" && initials(name)}
  </span>;
}

export default function WorkspaceAccount({ publicSession = false, showLabel = false }) {
  if (!publicSession && !canUseWorkspaceRecords(workspaceProjectId)) return null;
  return <AccountDialog publicSession={publicSession} showLabel={showLabel} />;
}

function AccountDialog({ publicSession, showLabel }) {
  const dialog = useRef(null);
  const titleId = useId();
  const [profile, setProfile] = useState(null);
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState(null);
  const [canLeave, setCanLeave] = useState(false);
  const [membersOpen, setMembersOpen] = useState(false);
  const membersId = useId();
  const dirty = Boolean(draft && profile && (
    draft.name.trim() !== profile.name || draft.avatar !== profile.avatar || draft.language !== getLanguage()
  ));

  useEffect(() => {
    const controller = new AbortController();
    readWorkspaceRecord("profile", { signal: controller.signal }).then(next => {
      setProfile(next);
      if (next.language && !document.cookie.split(";").some(key => key.trim().startsWith("plotflow_language="))) {
        setLanguage(next.language);
      }
    }).catch(() => {});
    return () => controller.abort();
  }, []);

  async function open() {
    setMessage("");
    setMembers(null);
    setMembersOpen(false);
    setCanLeave(false);
    setDraft(profile && { name: profile.name, avatar: profile.avatar, language: getLanguage() });
    dialog.current.showModal();
    if (profile) return;
    setBusy(true);
    try {
      const next = await readWorkspaceRecord("profile");
      setProfile(next);
      setDraft({ name: next.name, avatar: next.avatar, language: getLanguage() });
    } catch {
      setMessage(t("Unable to load your profile."));
    } finally { setBusy(false); }
  }

  async function save(event) {
    event.preventDefault();
    if (!dirty || busy) return;
    setBusy(true);
    setMessage("");
    try {
      const next = await writeWorkspaceRecord("profile", draft);
      setProfile(next);
      setDraft({ name: next.name, avatar: next.avatar, language: next.language });
      setLanguage(next.language);
      setMessage(t("Profile saved."));
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  async function showMembers() {
    if (membersOpen) {
      setMembersOpen(false);
      return;
    }
    if (members) {
      setMembersOpen(true);
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      setMembers((await readWorkspaceRecord("members")).members);
      setMembersOpen(true);
    }
    catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  async function updateMember(email, role) {
    setBusy(true);
    setMessage("");
    try {
      setMembers((await writeWorkspaceRecord("members", { email, role })).members);
      setMessage(t("Project access updated."));
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  async function signOut() {
    setBusy(true);
    setMessage("");
    try {
      if (await prepareWorkspaceLogout()) { location.assign(signOutLink); return; }
      setMessage(t("Some changes are still on this device. You can stay to review them or sign out."));
      setCanLeave(true);
    } finally { setBusy(false); }
  }

  return <div className="pf-workspace-account">
    <button className={`pf-account-trigger${showLabel ? " pf-account-trigger--labeled" : ""}`} type="button" onClick={open} aria-label={t("Your account")} title={t("Your account")} aria-haspopup="dialog">
      <Avatar name={profile?.name} avatar={profile?.avatar} />
      {showLabel && <span>{t("Your account")}</span>}
    </button>
    <dialog className="pf-records-dialog pf-account-dialog" ref={dialog} aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{t("Your account")}</h2>
        <button className="pf-records-close" type="button" aria-label={t("Close")} onClick={() => dialog.current.close()} disabled={busy}>×</button>
      </header>
      <div className="pf-account-scroll">
        {profile && draft && <>
          <div className="pf-account-identity">
            <Avatar name={draft.name} avatar={draft.avatar} />
            <div><strong>{profile.name}</strong><small>{profile.email}</small></div>
            <span className="pf-records-role">{t(roleLabels[profile.role])}</span>
          </div>
          <form id={`${titleId}-profile`} className="pf-account-section" onSubmit={save}>
            <h3>{t("Hồ sơ")}</h3>
            <div className="pf-account-fields">
              <label className="pf-records-field">{t("Display name")}
                <input value={draft.name} maxLength={60} required onChange={event => setDraft({ ...draft, name: event.target.value })} />
              </label>
              <label className="pf-records-field">{t("Language")}
                <select value={draft.language} onChange={event => setDraft({ ...draft, language: event.target.value })}>
                  <option value="en" lang="en">English</option>
                  <option value="vi" lang="vi">Tiếng Việt</option>
                </select>
              </label>
            </div>
            <fieldset className="pf-avatar-options">
              <legend>{t("Avatar")}</legend>
              {avatarOptions.map(([id, label]) => <label key={id}>
                <input type="radio" name={`${titleId}-avatar`} value={id} checked={draft.avatar === id}
                  onChange={() => setDraft({ ...draft, avatar: id })} />
                <Avatar name={draft.name} avatar={id} />
                <span>{t(label)}</span>
              </label>)}
            </fieldset>
          </form>
          {!publicSession && <section className="pf-account-section">
            <h3>{t("Project tools")}</h3>
            <div className="pf-account-links">
              {profile.role !== "sales" && <ArtworkProfile projectId={workspaceProjectId} accountLabel={t("Activity and badges")} />}
              <a href={salesPath}>{t("Sales library")}</a>
              {profile.role === "admin" && import.meta.env.VITE_PLOTFLOW_PRIVATE_STAGING === "1" && <ReleaseReview />}
              {profile.role === "admin" && <button type="button" onClick={showMembers} disabled={busy} aria-expanded={membersOpen} aria-controls={membersId}>{t("Project members")}</button>}
            </div>
            {profile.role === "admin" && <section id={membersId} className="pf-records-members" aria-label={t("Project members")} hidden={!membersOpen}>
              {members?.map(member => <div className="pf-records-member" key={member.email}>
                <div><strong>{member.name}</strong><small>{member.email}</small></div>
                {member.editable
                  ? <select aria-label={`${t("Project role")} · ${member.email}`} value={member.role} disabled={busy}
                      onChange={event => updateMember(member.email, event.target.value)}>
                      {Object.entries(roleLabels).map(([role, label]) => <option value={role} key={role}>{t(label)}</option>)}
                    </select>
                  : <span className="pf-records-role">{t(roleLabels[member.role])}</span>}
              </div>)}
            </section>}
          </section>}
        </>}
        {canLeave && <p className="pf-account-feedback"><a href={signOutLink}>{t("Sign out and keep the local draft")}</a></p>}
      </div>
      <footer>
        {(busy || message) && <p className="pf-account-feedback" role="status">{busy ? t("Đang xử lý…") : message}</p>}
        <button type="button" className="pf-records-logout" onClick={signOut} disabled={busy}>{t("Sign out")}</button>
        {draft && <button type="submit" form={`${titleId}-profile`} className="pf-records-primary" disabled={busy || !dirty || !draft.name.trim()}>{t("Save profile")}</button>}
      </footer>
    </dialog>
  </div>;
}
