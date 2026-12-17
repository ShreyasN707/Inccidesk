import { Navigate, NavLink, Outlet, Route, Routes } from 'react-router-dom';
import { useAuth } from './auth.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Incidents from './pages/Incidents.jsx';
import IncidentDetail from './pages/IncidentDetail.jsx';
import { Runbooks, RunbookForm } from './pages/Runbooks.jsx';
import SendAlert from './pages/SendAlert.jsx';
import ApiKeys from './pages/ApiKeys.jsx';
import Users from './pages/Users.jsx';

function Layout() {
  const { user, logout } = useAuth();
  return (
    <>
      <header className="top">
        <strong>IncidentDesk</strong>
        <nav>
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/incidents">Incidents</NavLink>
          <NavLink to="/runbooks">Runbooks</NavLink>
          <NavLink to="/send-alert">Send alert</NavLink>
          {user.role === 'admin' && (
            <>
              <NavLink to="/api-keys">API keys</NavLink>
              <NavLink to="/users">Users</NavLink>
            </>
          )}
        </nav>
        <span className="who">{user.name} ({user.role}) <button onClick={logout}>Log out</button></span>
      </header>
      <main><Outlet /></main>
    </>
  );
}

// Hiding routes is UX only; the API enforces auth and roles.
const Guard = ({ children }) => (useAuth().user ? children : <Navigate to="/login" replace />);
const AdminGuard = ({ children }) => (useAuth().user?.role === 'admin' ? children : <Navigate to="/" replace />);

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<Guard><Layout /></Guard>}>
        <Route index element={<Dashboard />} />
        <Route path="incidents" element={<Incidents />} />
        <Route path="incidents/:id" element={<IncidentDetail />} />
        <Route path="runbooks" element={<Runbooks />} />
        <Route path="runbooks/:id" element={<RunbookForm />} />
        <Route path="send-alert" element={<SendAlert />} />
        <Route path="api-keys" element={<AdminGuard><ApiKeys /></AdminGuard>} />
        <Route path="users" element={<AdminGuard><Users /></AdminGuard>} />
      </Route>
      <Route path="*" element={<main><h1>Page not found</h1><NavLink to="/">Back to the dashboard</NavLink></main>} />
    </Routes>
  );
}
