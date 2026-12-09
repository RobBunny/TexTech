import { Link, NavLink, Outlet } from "react-router-dom";
import { Building2, Layers3, MapPin } from "lucide-react";
import { useState } from "react";
import { useAuth } from "../auth-context";

export function Notice({ children, error = false }) {
  return <div className={`market-notice${error ? " is-error" : ""}`} role={error ? "alert" : "status"}>{children}</div>;
}
export function Empty({ title, children }) {
  return <div className="empty-state"><Layers3 size={36} /><h2>{title}</h2><div>{children}</div></div>;
}
export function Tags({ values = [] }) {
  return <div className="tags">{values.map(value => <span key={value}>{value}</span>)}</div>;
}
export function FactoryImage({ src, name, className = "" }) {
  const [failedSrc, setFailedSrc] = useState(null);
  return src && failedSrc !== src
    ? <img className={`factory-image ${className}`} src={src} alt={`${name} factory`} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailedSrc(src)} />
    : <div className={`image-placeholder ${className}`}><Building2 size={48} /><span>Factory profile</span></div>;
}
export function FactoryCard({ factory }) {
  return <article className="factory-card">
    <Link to={`/factories/${factory.slug}`} tabIndex={-1} aria-hidden="true"><FactoryImage src={factory.images?.[0]} name={factory.name} /></Link>
    <div className="factory-card-body"><p className="location"><MapPin size={15} />{[factory.city, factory.country].filter(Boolean).join(", ")}</p>
      <h2><Link to={`/factories/${factory.slug}`}>{factory.name}</Link></h2>
      <p>{factory.short_description}</p><Tags values={factory.specialties.slice(0, 3)} />
      {factory.capabilities && <p className="capability-preview">{factory.capabilities}</p>}
      <Link className="text-link" to={`/factories/${factory.slug}`}>View Factory</Link>
    </div>
  </article>;
}
export function Marketplace() {
  const { user, loading, logout } = useAuth();
  const [error, setError] = useState("");
  async function signOut() { try { await logout(); setError(""); } catch (failure) { setError(failure.message); } }
  return <div className="marketplace"><header className="market-header">
    <Link className="market-brand" to="/factories"><Layers3 size={27} /><span>TEX<b>TECH</b></span></Link>
    <nav aria-label="Main navigation"><NavLink to="/factories">Discover factories</NavLink>
      {user?.account_type === "textile_supplier" && <NavLink to="/supplier">My factory</NavLink>}
    </nav>
    <div className="account-actions">{loading ? <span>Loading account…</span> : user ? <><span>{user.full_name}</span><button className="button secondary" onClick={signOut}>Log out</button></> : <Link className="button secondary" to="/login">Sign in</Link>}</div>
  </header>{error && <Notice error>{error}</Notice>}<Outlet />
    <footer className="market-footer"><span>TEXTECH · The fabric sourcing network</span><span>Discover expertise. Build better connections.</span></footer>
  </div>;
}
