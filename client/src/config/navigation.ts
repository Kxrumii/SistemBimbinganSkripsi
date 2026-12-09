import type { LucideIcon } from 'lucide-react';
import {
  BarChart3, BookOpen, Calendar, CheckSquare, FileText, GraduationCap, LayoutGrid, MessageSquare, Users,
} from 'lucide-react';
import type { UserRole } from '../types';

export interface NavItem {
  id: string;
  label: string;
  path: string;
  icon: LucideIcon;
  roles: UserRole[];
}

export const NAV_ITEMS: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', path: '/app/dashboard', icon: LayoutGrid, roles: ['ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'judul', label: 'Pengajuan Judul', path: '/app/judul', icon: FileText, roles: ['ADMIN', 'MAHASISWA'] },
  { id: 'bimbingan', label: 'Mahasiswa Bimbingan', path: '/app/bimbingan', icon: GraduationCap, roles: ['DOSEN'] },
  { id: 'jadwal', label: 'Jadwal Bimbingan', path: '/app/jadwal', icon: Calendar, roles: ['DOSEN', 'MAHASISWA'] },
  { id: 'revisi', label: 'Berkas Revisi', path: '/app/revisi', icon: CheckSquare, roles: ['DOSEN', 'MAHASISWA'] },
  { id: 'catatan', label: 'Catatan Dosen', path: '/app/catatan', icon: MessageSquare, roles: ['ADMIN', 'DOSEN', 'MAHASISWA'] },
  { id: 'progres-mhs', label: 'Progres Skripsi', path: '/app/progres', icon: BarChart3, roles: ['MAHASISWA'] },
  { id: 'progres', label: 'Monitoring Progres', path: '/app/progres', icon: BarChart3, roles: ['DOSEN', 'ADMIN'] },
  { id: 'pengguna', label: 'Kelola Pengguna', path: '/app/pengguna', icon: Users, roles: ['ADMIN'] },
  { id: 'skripsi', label: 'Skripsi & Pembimbing', path: '/app/skripsi', icon: BookOpen, roles: ['ADMIN'] },
];

export function getNavItems(role: UserRole): NavItem[] {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

/** Role yang boleh membuka path tertentu. Dipakai RequireRole di App.tsx. */
export function rolesForPath(path: string): UserRole[] {
  const roles = NAV_ITEMS.filter((item) => item.path === path).flatMap((item) => item.roles);
  return [...new Set(roles)];
}
