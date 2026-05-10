'use client';

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Plus, X, Trash2, Edit3, Save } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function SuperAdminTeamsPage() {
  const [orgs, setOrgs] = useState<any[]>([]);
  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', maxMembers: 10, status: 'active' });

  useEffect(() => { loadOrgs(); }, []);

  function loadOrgs() {
    const userId = sessionStorage.getItem('userId');
    fetch(`${API}/api/orgs`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setOrgs);
  }

  async function createOrg() {
    const userId = sessionStorage.getItem('userId');
    await fetch(`${API}/api/orgs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userId! },
      body: JSON.stringify({ name: newName }),
    });
    setShowCreate(false);
    setNewName('');
    loadOrgs();
  }

  function startEdit(org: any) {
    setEditingId(org.id);
    setEditForm({ name: org.name, maxMembers: org.maxMembers, status: org.status });
  }

  async function saveEdit() {
    const userId = sessionStorage.getItem('userId');
    await fetch(`${API}/api/orgs/${editingId}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', 'x-user-id': userId! },
      body: JSON.stringify(editForm),
    });
    setEditingId(null);
    loadOrgs();
  }

  async function deleteOrg(orgId: string) {
    if (!confirm('确定删除此团队？所有相关数据将被级联删除。')) return;
    const userId = sessionStorage.getItem('userId');
    await fetch(`${API}/api/orgs/${orgId}`, {
      method: 'DELETE',
      headers: { 'x-user-id': userId! },
    });
    loadOrgs();
  }

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">团队管理</h1>
        <Button onClick={() => setShowCreate(true)}><Plus className="h-4 w-4 mr-2" />创建团队</Button>
      </div>

      {showCreate && (
        <Card className="mb-6">
          <CardContent className="pt-6 flex gap-3">
            <Input placeholder="团队名称" value={newName} onChange={e => setNewName(e.target.value)} className="max-w-xs" />
            <Button onClick={createOrg}>确认创建</Button>
            <Button variant="outline" onClick={() => setShowCreate(false)}><X className="h-4 w-4" /></Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">团队列表</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>名称</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>成员上限</TableHead>
                <TableHead>创建时间</TableHead>
                <TableHead>操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orgs.map(org => (
                <TableRow key={org.id}>
                  <TableCell className="font-medium">
                    {editingId === org.id ? (
                      <Input value={editForm.name} onChange={e => setEditForm(f => ({ ...f, name: e.target.value }))} className="h-8" />
                    ) : org.name}
                  </TableCell>
                  <TableCell>{org.slug}</TableCell>
                  <TableCell>
                    {editingId === org.id ? (
                      <select className="h-8 rounded border border-input bg-background px-2 text-sm" value={editForm.status} onChange={e => setEditForm(f => ({ ...f, status: e.target.value }))}>
                        <option value="active">active</option>
                        <option value="disabled">disabled</option>
                      </select>
                    ) : (
                      <Badge variant={org.status === 'active' ? 'default' : 'secondary'}>{org.status}</Badge>
                    )}
                  </TableCell>
                  <TableCell>
                    {editingId === org.id ? (
                      <Input type="number" value={editForm.maxMembers} onChange={e => setEditForm(f => ({ ...f, maxMembers: parseInt(e.target.value) || 10 }))} className="h-8 w-20" />
                    ) : org.maxMembers}
                  </TableCell>
                  <TableCell>{new Date(org.createdAt).toLocaleDateString()}</TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      {editingId === org.id ? (
                        <Button variant="ghost" size="sm" onClick={saveEdit}><Save className="h-4 w-4 text-green-600" /></Button>
                      ) : (
                        <Button variant="ghost" size="sm" onClick={() => startEdit(org)}><Edit3 className="h-4 w-4" /></Button>
                      )}
                      <Button variant="ghost" size="sm" className="text-red-500" onClick={() => deleteOrg(org.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
