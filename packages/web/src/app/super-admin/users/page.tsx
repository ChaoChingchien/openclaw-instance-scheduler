'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Trash2, Plus, X } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function SuperAdminUsersPage() {
  const [orgs, setOrgs] = useState<any[]>([]);
  const [usersByOrg, setUsersByOrg] = useState<Record<string, any[]>>({});
  const [selectedOrg, setSelectedOrg] = useState<string | null>(null);
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ email: '', password: '', displayName: '', role: 'member' });

  useEffect(() => {
    const userId = sessionStorage.getItem('userId');
    fetch(`${API}/api/orgs`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setOrgs);
  }, []);

  function loadUsers(orgId: string) {
    const userId = sessionStorage.getItem('userId');
    fetch(`${API}/api/orgs/${orgId}/users`, { headers: { 'x-user-id': userId! } })
      .then(r => r.json()).then(data => {
        setUsersByOrg(prev => ({ ...prev, [orgId]: data }));
      });
  }

  function selectOrg(orgId: string) {
    setSelectedOrg(orgId);
    if (!usersByOrg[orgId]) loadUsers(orgId);
    setShowAdd(false);
  }

  async function addUser() {
    const userId = sessionStorage.getItem('userId');
    await fetch(`${API}/api/orgs/${selectedOrg}/users`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userId! },
      body: JSON.stringify(form),
    });
    setShowAdd(false);
    setForm({ email: '', password: '', displayName: '', role: 'member' });
    if (selectedOrg) loadUsers(selectedOrg);
  }

  async function deleteUser(uid: string) {
    const userId = sessionStorage.getItem('userId');
    await fetch(`${API}/api/users/${uid}`, {
      method: 'DELETE',
      headers: { 'x-user-id': userId! },
    });
    if (selectedOrg) loadUsers(selectedOrg);
  }

  const currentUsers = selectedOrg ? usersByOrg[selectedOrg] || [] : [];
  const selectedOrgName = orgs.find(o => o.id === selectedOrg)?.name || '';

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">用户管理</h1>
      <p className="text-muted-foreground mb-6">跨团队浏览和管理所有用户。</p>

      <div className="flex gap-2 mb-6 flex-wrap">
        {orgs.map(org => (
          <Button
            key={org.id}
            variant={selectedOrg === org.id ? 'default' : 'outline'}
            size="sm"
            onClick={() => selectOrg(org.id)}
          >
            {org.name}
          </Button>
        ))}
      </div>

      {selectedOrg && (
        <>
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold">{selectedOrgName} — 成员列表</h2>
            <Button size="sm" onClick={() => setShowAdd(true)}>
              <Plus className="h-4 w-4 mr-2" />添加成员
            </Button>
          </div>

          {showAdd && (
            <Card className="mb-6">
              <CardContent className="pt-6">
                <div className="grid grid-cols-2 gap-4">
                  <Input placeholder="邮箱" value={form.email} onChange={e => setForm(f => ({ ...f, email: e.target.value }))} />
                  <Input placeholder="密码" type="password" value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
                  <Input placeholder="显示名称" value={form.displayName} onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))} />
                  <select className="flex h-10 rounded-md border border-input bg-background px-3 py-2 text-sm" value={form.role} onChange={e => setForm(f => ({ ...f, role: e.target.value }))}>
                    <option value="member">成员</option>
                    <option value="team_admin">管理员</option>
                  </select>
                </div>
                <div className="flex gap-2 mt-4">
                  <Button onClick={addUser}>确认添加</Button>
                  <Button variant="outline" onClick={() => setShowAdd(false)}><X className="h-4 w-4 mr-2" />取消</Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>名称</TableHead>
                    <TableHead>邮箱</TableHead>
                    <TableHead>角色</TableHead>
                    <TableHead>状态</TableHead>
                    <TableHead>最后登录</TableHead>
                    <TableHead>操作</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {currentUsers.length === 0 && (
                    <TableRow><TableCell colSpan={6} className="text-center text-muted-foreground">暂无成员</TableCell></TableRow>
                  )}
                  {currentUsers.map((u: any) => (
                    <TableRow key={u.id}>
                      <TableCell className="font-medium">{u.displayName}</TableCell>
                      <TableCell>{u.email}</TableCell>
                      <TableCell><Badge variant={u.role === 'team_admin' ? 'default' : 'secondary'}>{u.role}</Badge></TableCell>
                      <TableCell><Badge variant={u.status === 'active' ? 'default' : 'secondary'}>{u.status}</Badge></TableCell>
                      <TableCell className="text-muted-foreground text-xs">{u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : '-'}</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm" className="text-red-500" onClick={() => deleteUser(u.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
