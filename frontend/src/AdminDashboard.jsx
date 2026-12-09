import { useCallback, useEffect, useState } from "react";
import { Bell, CheckCircle2, LogOut, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import "./AdminDashboard.css";

const LOCAL_API_HOSTS = new Set(["localhost", "127.0.0.1"]);
const API_BASE = import.meta.env.VITE_API_URL || (LOCAL_API_HOSTS.has(window.location.hostname)
  ? `http://${window.location.hostname}:8000`
  : window.location.origin);

async function apiRequest(path, options = {}) {
  const response = await fetch(`${API_BASE.replace(/\/$/, "")}${path}`, {
    credentials: "include", ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers }
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.detail || "The request could not be completed.");
  return data;
}

export default function AdminDashboard({ account, onLogout }) {
  const [status, setStatus] = useState("pending");
  const [buyers, setBuyers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    setError("");
    try {
      const [buyerData, notificationData] = await Promise.all([
        apiRequest(`/api/admin/foreign-buyers?status=${status}`),
        apiRequest("/api/admin/notifications")
      ]);
      setBuyers(buyerData.items);
      setNotifications(notificationData.items);
      setUnreadCount(notificationData.unread_count);
    } catch (requestError) { setError(requestError.message); }
    finally { setLoading(false); }
  }, [status]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 30000);
    return () => window.clearInterval(timer);
  }, [refresh]);

  async function updateApproval(buyer, nextStatus) {
    setBusyId(buyer.id); setMessage(""); setError("");
    try {
      await apiRequest(`/api/admin/foreign-buyers/${buyer.id}/approval`, {
        method: "PATCH", body: JSON.stringify({ status: nextStatus })
      });
      setMessage(`${buyer.full_name}'s account was ${nextStatus}. The buyer was notified.`);
      await refresh();
    } catch (requestError) { setError(requestError.message); }
    finally { setBusyId(""); }
  }

  async function markRead() {
    try { await apiRequest("/api/admin/notifications/read", { method: "POST" }); await refresh(); }
    catch (requestError) { setError(requestError.message); }
  }

  return <main className="admin-dashboard">
    <header className="admin-header">
      <div><span className="eyebrow">TEXTECH ADMINISTRATION</span><h1>Foreign buyer approvals</h1><p>Welcome, {account.full_name}. Review verified buyer accounts and their organization details.</p></div>
      <div className="admin-header-actions"><span className="admin-bell"><Bell size={18} />{unreadCount > 0 && <b>{unreadCount}</b>}</span><button type="button" onClick={refresh}><RefreshCw size={16} />Refresh</button><button type="button" onClick={onLogout}><LogOut size={16} />Sign out</button></div>
    </header>
    <section className="admin-notifications"><div><h2><Bell size={18} /> Notifications</h2><p>{unreadCount ? `${unreadCount} unread notification${unreadCount === 1 ? "" : "s"}` : "You are up to date."}</p></div><button type="button" onClick={markRead} disabled={!unreadCount}>Mark all read</button>
      {notifications.slice(0, 5).map((item) => <article className={item.read ? "admin-notice read" : "admin-notice"} key={item.id}><strong>{item.title}</strong><p>{item.body}</p><time>{item.created_at ? new Date(item.created_at).toLocaleString() : ""}</time></article>)}
    </section>
    <section className="admin-queue"><div className="admin-queue-heading"><div><h2><ShieldCheck size={19} /> Buyer review queue</h2><p>New foreign buyers appear here after email verification. The queue refreshes every 30 seconds.</p></div><label>Show<select value={status} onChange={(event) => { setLoading(true); setStatus(event.target.value); }}><option value="pending">Pending approval</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="all">All verified buyers</option></select></label></div>
      {message && <p className="admin-feedback success" role="status">{message}</p>}{error && <p className="admin-feedback error" role="alert">{error}</p>}
      {loading ? <p className="admin-empty">Loading buyer accounts…</p> : buyers.length ? <div className="admin-buyer-list">{buyers.map((buyer) => <article className="admin-buyer-card" key={buyer.id}>
        <div className="admin-buyer-title"><div><h3>{buyer.organization || "Organization not provided"}</h3><p>{buyer.full_name} · {buyer.contact_person || "Contact not provided"}</p></div><span className={`admin-status ${buyer.buyer_approval_status || "pending"}`}>{(buyer.buyer_approval_status || "pending").replaceAll("_", " ")}</span></div>
        <dl><div><dt>Email</dt><dd><a href={`mailto:${buyer.work_email}`}>{buyer.work_email}</a></dd></div><div><dt>Phone</dt><dd>{buyer.phone || "Not provided"}</dd></div><div><dt>Country</dt><dd>{buyer.country || "Not provided"}</dd></div><div><dt>Website</dt><dd>{buyer.website ? <a href={/^https?:\/\//i.test(buyer.website) ? buyer.website : `https://${buyer.website}`} target="_blank" rel="noreferrer">{buyer.website}</a> : "Not provided"}</dd></div><div><dt>Email verified</dt><dd>{buyer.email_verified_at ? new Date(buyer.email_verified_at).toLocaleString() : "Verified"}</dd></div></dl>
        {buyer.buyer_approval_status === "pending" && <div className="admin-card-actions"><button className="approve" type="button" disabled={busyId === buyer.id} onClick={() => updateApproval(buyer, "approved")}><CheckCircle2 size={16} />Approve buyer</button><button className="reject" type="button" disabled={busyId === buyer.id} onClick={() => updateApproval(buyer, "rejected")}><XCircle size={16} />Reject</button></div>}
      </article>)}</div> : <p className="admin-empty">{status === "pending" ? "No verified foreign buyers are waiting for approval." : "No buyer accounts found for this filter."}</p>}
    </section>
  </main>;
}
