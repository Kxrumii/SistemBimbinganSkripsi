import type { ReactElement } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { MainLayout } from './components/layout/MainLayout';
import { RequireAuth } from './components/routing/RequireAuth';
import { RequireRole } from './components/routing/RequireRole';
import { rolesForPath } from './config/navigation';
import { AuthProvider } from './contexts/AuthContext';
import { LoginPage } from './pages/LoginPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { PengajuanJudulPage } from './pages/judul/PengajuanJudulPage';
import { JadwalBimbinganPage } from './pages/jadwal/JadwalBimbinganPage';
import { BerkasRevisiPage } from './pages/revisi/BerkasRevisiPage';
import { CatatanDosenPage } from './pages/catatan/CatatanDosenPage';
import { ProgresPage } from './pages/progres/ProgresPage';
import { GuidanceCardPage } from './pages/progres/GuidanceCardPage';
import { KelolaPenggunaPage } from './pages/pengguna/KelolaPenggunaPage';
import { SkripsiPembimbingPage } from './pages/skripsi/SkripsiPembimbingPage';
import { MahasiswaBimbinganPage } from './pages/bimbingan/MahasiswaBimbinganPage';
import { NotFoundPage } from './pages/NotFoundPage';

const guarded = (path: string, element: ReactElement) => (
  <RequireRole roles={rolesForPath(`/app/${path}`)}>{element}</RequireRole>
);

export function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<LoginPage />} />

          {/* Layout tanpa path: alamat tidak dikenal tetap butuh login, lalu tampil "Halaman tidak ditemukan". */}
          <Route
            element={
              <RequireAuth>
                <MainLayout />
              </RequireAuth>
            }
          >
            <Route path="app">
              <Route index element={<Navigate to="dashboard" replace />} />
              <Route path="dashboard" element={guarded('dashboard', <DashboardPage />)} />
              <Route path="judul" element={guarded('judul', <PengajuanJudulPage />)} />
              <Route path="bimbingan" element={guarded('bimbingan', <MahasiswaBimbinganPage />)} />
              <Route path="jadwal" element={guarded('jadwal', <JadwalBimbinganPage />)} />
              <Route path="revisi" element={guarded('revisi', <BerkasRevisiPage />)} />
              <Route path="catatan" element={guarded('catatan', <CatatanDosenPage />)} />
              <Route path="progres" element={guarded('progres', <ProgresPage />)} />
              {/* CLR-010: kartu bimbingan; scope ditegakkan server (di luar scope → 404) */}
              <Route path="progres/:thesisId/kartu" element={guarded('progres', <GuidanceCardPage />)} />
              <Route path="pengguna" element={guarded('pengguna', <KelolaPenggunaPage />)} />
              <Route path="skripsi" element={guarded('skripsi', <SkripsiPembimbingPage />)} />
            </Route>
            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
}

export default App;
