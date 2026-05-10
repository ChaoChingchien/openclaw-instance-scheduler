'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { LayoutDashboard, MessageSquare, Users, FolderOpen, Settings, LogOut } from 'lucide-react';

const allNavItems = [
  { label: '仪表盘', href: '/team', icon: LayoutDashboard },
  { label: '对话', href: '/team/chat', icon: MessageSquare },
  { label: '成员管理', href: '/team/members', icon: Users },
  { label: '文件', href: '/team/files', icon: FolderOpen },
  { label: '团队设置', href: '/team/settings', icon: Settings },
];

const memberNavItems = allNavItems.filter(
  item => item.label !== '成员管理' && item.label !== '团队设置'
);

export default function TeamLayout({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<any>(null);
  const pathname = usePathname();

  useEffect(() => {
    const userId = sessionStorage.getItem('userId');
    if (!userId) {
      window.location.href = '/';
    } else {
      setUser({
        displayName: sessionStorage.getItem('displayName'),
        role: sessionStorage.getItem('role'),
      });
    }
  }, []);

  function handleLogout() {
    sessionStorage.clear();
    window.location.href = '/';
  }

  const role = user?.role;
  const navItems = role === 'member' ? memberNavItems : allNavItems;
  const roleLabel = role === 'team_admin' ? '团队管理员' : role === 'super_admin' ? '超级管理员' : '团队成员';

  return (
    <div className="flex min-h-screen">
      <aside className="w-60 bg-indigo-950 text-white flex flex-col">
        <div className="p-6">
          <h2 className="text-lg font-bold">团队面板</h2>
          <p className="text-xs text-indigo-300 mt-1">{roleLabel}</p>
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
                  active ? 'bg-indigo-800 text-white' : 'text-indigo-200 hover:bg-indigo-800 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="p-4 border-t border-indigo-800">
          <div className="text-sm font-medium">{user?.displayName || '用户'}</div>
          <div className="text-xs text-indigo-300 mb-2">{user?.role}</div>
          <Button variant="outline" size="sm" className="w-full text-indigo-200 border-indigo-700" onClick={handleLogout}>
            <LogOut className="h-4 w-4 mr-2" />退出
          </Button>
        </div>
      </aside>
      <main className="flex-1 bg-slate-50 p-8">{children}</main>
    </div>
  );
}
