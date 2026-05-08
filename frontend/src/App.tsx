import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Login from './pages/Login.tsx';
import Dashboard from './pages/Dashboard.tsx';
import Connect from './pages/Connect.tsx';
import Disparos from './pages/Disparos.tsx';
import Historico from './pages/Historico.tsx';
import Sidebar from './components/Sidebar.tsx';

function ProtectedLayout({ children }: { children: React.ReactNode }) {
  const token = localStorage.getItem('token');
  if (!token) return <Navigate to="/login" replace />;
  return (
    <div className="flex h-screen bg-gray-950 overflow-hidden">
      <Sidebar />
      <main className="flex-1 overflow-y-auto p-8">
        {children}
      </main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route
          path="/"
          element={
            <ProtectedLayout>
              <Dashboard />
            </ProtectedLayout>
          }
        />
        <Route
          path="/connect"
          element={
            <ProtectedLayout>
              <Connect />
            </ProtectedLayout>
          }
        />
        <Route
          path="/disparos"
          element={
            <ProtectedLayout>
              <Disparos />
            </ProtectedLayout>
          }
        />
        <Route
          path="/historico"
          element={
            <ProtectedLayout>
              <Historico />
            </ProtectedLayout>
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
