import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';

const links = [['/top-10', 'Top 10'], ['/charts', 'Charts'], ['/new-music', 'New music'], ['/artists', 'Artists']];

export default function Layout() {
  const [q, setQ] = useState('');
  const navigate = useNavigate();
  const submit = (e) => {
    e.preventDefault();
    if (q.trim().length >= 2) navigate(`/search?q=${encodeURIComponent(q.trim())}`);
  };
  return (
    <>
      <header className="site-header">
        <div className="wrap bar">
          <Link to="/" className="brand" aria-label="Ethiopian Top 10 home">
            <span className="brand-mark" aria-hidden="true">፲</span>
            <span>Ethiopian Top 10</span>
          </Link>
          <nav className="nav" aria-label="Main">
            {links.map(([to, label]) => <NavLink key={to} to={to}>{label}</NavLink>)}
          </nav>
          <form className="search" onSubmit={submit} role="search">
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search songs or artists" aria-label="Search songs or artists" />
          </form>
        </div>
        <div className="flag-band" aria-hidden="true"><i /><i /><i /></div>
      </header>
      <main><Outlet /></main>
      <footer className="site-footer">
        <div className="wrap">
          <p>A weekly chart of the most-watched Ethiopian music on YouTube. Weeks run Monday to Sunday, Addis Ababa time.</p>
          <p><Link to="/admin">Admin</Link></p>
        </div>
      </footer>
    </>
  );
}
