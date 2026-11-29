import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { MainLayout } from './components/layout/MainLayout';
import { DashboardPage } from './pages/DashboardPage';
import { PengajuanJudulPage } from './pages/PengajuanJudulPage';
import { JadwalBimbinganPage } from './pages/JadwalBimbinganPage';
import { BerkasRevisiPage } from './pages/BerkasRevisiPage';
import { CatatanDosenPage } from './pages/CatatanDosenPage';
import { MonitoringProgresPage } from './pages/MonitoringProgresPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user } = useAuth();
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/login" replace />} />
      <Route path="/login" element={<LoginPage />} />
      
      <Route 
        path="/app" 
        element={
          <ProtectedRoute>
            <MainLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="dashboard" replace />} />
        <Route path="dashboard" element={<DashboardPage />} />
        <Route path="judul" element={<PengajuanJudulPage />} />
        <Route path="jadwal" element={<JadwalBimbinganPage />} />
        <Route path="revisi" element={<BerkasRevisiPage />} />
        <Route path="catatan" element={<CatatanDosenPage />} />
        <Route path="progres" element={<MonitoringProgresPage />} />
        
        {/* Placeholder untuk link sidebar lainnya */}
        <Route path="judul" element={<div className="p-8 text-center text-slate-500">Halaman Pengajuan Judul (SBS-07)</div>} />
        <Route path="jadwal" element={<div className="p-8 text-center text-slate-500">Halaman Jadwal Bimbingan (SBS-08)</div>} />
        <Route path="revisi" element={<div className="p-8 text-center text-slate-500">Halaman Berkas Revisi (SBS-09)</div>} />
        <Route path="catatan" element={<div className="p-8 text-center text-slate-500">Halaman Catatan Dosen (SBS-10)</div>} />
        <Route path="progres" element={<div className="p-8 text-center text-slate-500">Halaman Monitoring Progres (SBS-11)</div>} />
      </Route>

      <Route path="*" element={<Navigate to="/login" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;