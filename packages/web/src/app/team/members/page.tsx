'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, X, UserPlus } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function TeamMembersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', displayName: '', role: 'member' });
  const [currentRole, setCurrentRole] = useState<string | null>(null);

  useEffect(() => {
    const role = sessionStorage.getItem('role');
    setCurrentRole(role);
    if (role !== 'team_admin' && role !== 'super_admin') {
      window.location.href = '/team';
      return;
    }
    loadUsers();
  }, []);

  function loadUsers() {
    const userId = sessionStorage.getItem('userId');
    const orgId = sessionStorage.getItem('orgId');
    fetch(`${API}/api/orgs/${orgId}/users`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setUsers);
  }

  async function addUser() {
    const userId = sessionStorage.getItem('userId');
    const orgId = sessionStorage.getItem('orgId');
    await fetch(`${API}/api/orgs/${orgId}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userId! },
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    setForm({ email: '', password: '', displayName: '', role: 'member' });
    loadUsers();
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">成员管理</h1>
        {currentRole === 'team_admin' && (
          <Button onClick={() => setShowAdd(true)}><UserPlus className="h-4 w-4 mr-2" />添加成员</Button>
        )}
      </div>

      {showAdd && (
        <Card className="mb-6">
          <CardContent className="pt-6">
            <div className="grid grid-cols-2 gap-4">
              <Input placeholder="邮箱" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
              <Input placeholder="密码" type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
              <Input placeholder="显示名称" value={form.displayName} onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))} />
              <select className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
                <option value="member">成员</option>
                <option value="team_admin">管理员</option>
              </select>
            </div>
            <div className="flex gap-2 mt-4">
              <Button onClick={addUser}>添加</Button>
              <Button variant="outline" onClick={() => setShowAdd(false)}><X className="h-4 w-4 mr-2" />取消</Button>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">成员列表</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名称</TableHead>
                <TableHead>邮箱</TableHead>
                <TableHead>角色</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>最后登录</TableHead>
                {currentRole === 'team_admin' && <TableHead>操作</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map(u => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.displayName}</TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell><Badge variant={u.role === 'team_admin' ? 'default' : 'secondary'}>{u.role}</Badge></TableCell>
                  <TableCell><Badge variant={u.status === 'active' ? 'default' : 'secondary'}>{u.status}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '-'}</TableCell>
                  {currentRole === 'team_admin' && (
                    <TableCell>
                      <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-700">删除</Button>
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
