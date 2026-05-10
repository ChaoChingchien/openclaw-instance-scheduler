'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { LayoutDashboard, Building2, Users, FolderOpen, LogOut } from 'lucide-react';

const navItems = [
  { label: '仪表盘', href: '/super-admin', icon: LayoutDashboard },
  { label: '团队管理', href: '/super-admin/teams', icon: Building2 },
  { label: '用户管理', href: '/super-admin/users', icon: Users },
  { label: '文件管理', href: '/super-admin/files', icon: FolderOpen },
];

export default function SuperAdminLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const pathname = usePathname();

  useEffect(() => {
    const userId = sessionStorage.getItem('userId');
    const role = sessionStorage.getItem('role');
    if (!userId || role !== 'super_admin') {
      window.location.href = '/';
    } else {
      setUser({ displayName: sessionStorage.getItem('displayName') });
    }
  }, []);

  function handleLogout() {
    sessionStorage.clear();
    window.location.href = '/';
  }

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 bg-slate-900 text-white flex flex-col">
        <div className="p-6">
          <h2 className="text-lg font-bold">OpenClaw</h2>
          <p className="text-xs text-slate-400 mt-1">超级管理员面板</p>
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {navItems.map(item => {
            const Icon = item.icon;
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`flex items-center gap-3 px-3 py-2 rounded-md text-sm transition-colors ${
                  active ? 'bg-slate-700 text-white' : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-slate-700">
          <div className="text-sm mb-2">{user?.displayName || '超级管理员'}</div>
          <Button variant="outline" size="sm" className="w-full text-slate-300 border-slate-600" onClick={handleLogout}>
            <LogOut className="h-4 w-4 mr-2" />退出
          </Button>
        </div>
      </aside>
      <main className="flex-1 bg-slate-50 p-8">{children}</main>
    </div>
  );
}
