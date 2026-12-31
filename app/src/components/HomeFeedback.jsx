import { useId, useState } from "react";
import { t } from "../i18n/language.js";
import Button from "./Button.jsx";

const FEEDBACK_EMAIL = "phongtran7076@gmail.com";

export default function HomeFeedback({ translate = t }) {
  const uiText = translate;
  const fieldId = useId();
  const [feedback, setFeedback] = useState("");
  const [sendStatus, setSendStatus] = useState("idle");

  async function sendFeedback() {
    const value = feedback.trim();
    if (!value || sendStatus === "sending") return;
    setSendStatus("sending");
    try {
      const response = await fetch(`https://formsubmit.co/ajax/${FEEDBACK_EMAIL}`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({ _subject: "PlotFlow · Product feedback", _template: "table", source: "PlotFlow Home", message: value }),
      });
      if (!response.ok) throw new Error("send failed");
      try {
        const history = JSON.parse(localStorage.getItem("plotflow-local-feedback-v1") || "[]");
        localStorage.setItem("plotflow-local-feedback-v1", JSON.stringify([{ text: value, createdAt: new Date().toISOString() }, ...(Array.isArray(history) ? history : [])].slice(0, 20)));
      } catch { /* best effort backup */ }
      setFeedback("");
      setSendStatus("sent");
      window.setTimeout(() => setSendStatus("idle"), 4200);
    } catch {
      setSendStatus("error");
    }
  }

  return (
    <section className="pf-home-feedback"><div><span>{uiText("BUILD THE NEXT VERSION")}</span><h2>{uiText("Shape what PlotFlow")} <em>{uiText("becomes next.")}</em></h2><p>{uiText("Nếu có một thao tác vẫn làm bạn mất nhịp, một feature còn thiếu, hay một chi tiết khiến workflow chưa đủ mượt — gửi thẳng cho Phong. Người gửi chỉ nhập và bấm gửi, không cần mở Gmail hay đăng nhập email.")}</p></div><div className="pf-home-feedback-box pf-liquid-glass"><label htmlFor={fieldId}>{uiText("What would make your workflow better?")}</label><textarea id={fieldId} value={feedback} onChange={(event) => { setFeedback(event.target.value); if (sendStatus === "error") setSendStatus("idle"); }} placeholder={uiText("Tell me what feels slow, repetitive, unclear — or what you wish PlotFlow could do next…")} rows={5} /><footer><small role="status">{sendStatus === "sent" ? uiText("✓ Feedback sent directly to Phong") : sendStatus === "error" ? uiText("Could not send. Please try again.") : uiText("Direct feedback · no email login required")}</small><Button variant="primary" size="sm" onClick={sendFeedback} disabled={!feedback.trim() || sendStatus === "sending"}>{sendStatus === "sending" ? uiText("Sending…") : sendStatus === "sent" ? uiText("Sent ✓") : uiText("Send feedback")}</Button></footer></div></section>
  );
}
