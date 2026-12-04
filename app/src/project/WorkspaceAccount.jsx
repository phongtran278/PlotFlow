import { useEffect, useId, useRef, useState } from "react";
import { getLanguage, setLanguage, t } from "../i18n/language.js";
import { prepareWorkspaceLogout } from "./CloudProjectState.js";
import ArtworkProfile from "./ArtworkProfile.jsx";
import { canUseWorkspaceRecords, readWorkspaceRecord, workspaceProjectId, writeWorkspaceRecord } from "./WorkspaceRecords.js";
import "./WorkspaceRecords.css";

const avatarOptions = [
  ["initials", "Initials"],
  ["sphere", "Sphere"],
  ["rings", "Rings"],
  ["tiles", "Tiles"],
];
const roleLabels = { admin: "Admin", editor: "Editor", viewer: "Viewer", sales: "Sales", revoked: "Access revoked" };
const signOutLink = "/cdn-cgi/access/logout";
const initials = name => name?.trim().split(/\s+/).slice(0, 2).map(word => [...word][0]).join("").toLocaleUpperCase() || "•";

function Avatar({ name, avatar = "initials" }) {
  return <span className={`pf-account-avatar pf-account-avatar--${avatar}`} aria-hidden="true">
    {avatar === "initials" && initials(name)}
  </span>;
}

export default function WorkspaceAccount() {
  if (!canUseWorkspaceRecords(workspaceProjectId)) return null;
  return <AccountDialog />;
}

function AccountDialog() {
  const dialog = useRef(null);
  const titleId = useId();
  const [profile, setProfile] = useState(null);
  const [draft, setDraft] = useState(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [members, setMembers] = useState(null);
  const [canLeave, setCanLeave] = useState(false);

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
    setBusy(true);
    setMessage("");
    try {
      const next = await writeWorkspaceRecord("profile", draft);
      setProfile(next);
      setLanguage(next.language);
      setMessage(t("Profile saved."));
    } catch (error) { setMessage(error.message); }
    finally { setBusy(false); }
  }

  async function showMembers() {
    setBusy(true);
    setMessage("");
    try { setMembers((await readWorkspaceRecord("members")).members); }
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
    <button className="pf-account-trigger" type="button" onClick={open} aria-label={t("Your account")} title={t("Your account")} aria-haspopup="dialog">
      <Avatar name={profile?.name} avatar={profile?.avatar} />
    </button>
    <dialog className="pf-records-dialog" ref={dialog} aria-labelledby={titleId}>
      <header>
        <h2 id={titleId}>{t("Your account")}</h2>
        <button className="pf-records-close" type="button" aria-label={t("Đóng")} onClick={() => dialog.current.close()} disabled={busy}>×</button>
      </header>
      {profile && draft && <form onSubmit={save}>
        <div className="pf-account-identity">
          <Avatar name={draft.name} avatar={draft.avatar} />
          <div><strong>{profile.name}</strong><small>{profile.email}</small></div>
          <span className="pf-records-role">{t(roleLabels[profile.role])}</span>
        </div>
        <label className="pf-records-field">{t("Display name")}
          <input value={draft.name} maxLength={60} required onChange={event => setDraft({ ...draft, name: event.target.value })} />
        </label>
        <fieldset className="pf-avatar-options">
          <legend>{t("Avatar")}</legend>
          {avatarOptions.map(([id, label]) => <label key={id} title={t(label)}>
            <input type="radio" name={`${titleId}-avatar`} value={id} checked={draft.avatar === id}
              onChange={() => setDraft({ ...draft, avatar: id })} aria-label={t(label)} />
            <Avatar name={draft.name} avatar={id} />
          </label>)}
        </fieldset>
        <label className="pf-records-field">{t("Language")}
          <select value={draft.language} onChange={event => setDraft({ ...draft, language: event.target.value })}>
            <option value="en" lang="en">English</option>
            <option value="vi" lang="vi">Tiếng Việt</option>
          </select>
        </label>
        <button type="submit" className="pf-records-primary" disabled={busy || !draft.name.trim()}>{t("Save profile")}</button>
      </form>}
      {profile && <div className="pf-account-links">
        {profile.role !== "sales" && <ArtworkProfile projectId={workspaceProjectId} accountLabel={t("Activity and badges")} />}
        <a href="/sales">{t("Sales library")}</a>
        {profile.role === "admin" && <button type="button" onClick={showMembers} disabled={busy}>{t("Project members")}</button>}
      </div>}
      {members && <section className="pf-records-members" aria-label={t("Project members")}>
        <h3>{t("Project members")}</h3>
        {members.map(member => <div className="pf-records-member" key={member.email}>
          <div><strong>{member.name}</strong><small>{member.email}</small></div>
          {member.editable
            ? <select aria-label={`${t("Project role")} · ${member.email}`} value={member.role} disabled={busy}
                onChange={event => updateMember(member.email, event.target.value)}>
                {Object.entries(roleLabels).map(([role, label]) => <option value={role} key={role}>{t(label)}</option>)}
              </select>
            : <span className="pf-records-role">{t(roleLabels[member.role])}</span>}
        </div>)}
      </section>}
      {busy && <p role="status">{t("Đang xử lý…")}</p>}
      {message && <p role="status">{message}</p>}
      <footer>
        <button type="button" className="pf-records-logout" onClick={signOut} disabled={busy}>
          <svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path fill="currentColor" d="M5 21q-.825 0-1.413-.588T3 19V5q0-.825.588-1.413T5 3h7v2H5v14h7v2H5Zm11-4-1.375-1.45 2.55-2.55H9v-2h8.175l-2.55-2.55L16 7l5 5-5 5Z" /></svg>
          {t("Sign out")}
        </button>
        {canLeave && <a href={signOutLink}>{t("Sign out and keep the local draft")}</a>}
      </footer>
    </dialog>
  </div>;
}
