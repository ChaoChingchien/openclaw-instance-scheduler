'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

function ResourceBar({ label, percent, used, limit, unit, color }: {
  label: string;
  percent: number;
  used: number;
  limit: number;
  unit: string;
  color: string;
}) {
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          {used.toFixed(1)}{unit} / {limit}{unit} ({percent.toFixed(1)}%)
        </span>
      </div>
      <div className="h-3 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
        <div
          className={`h-full ${color} rounded-full transition-all duration-500`}
          style={{ width: `${Math.min(percent, 100)}%` }}
        />
      </div>
    </div>
  );
}

export default function TeamDashboard() {
  const [instance, setInstance] = useState<any>(null);
  const [metrics, setMetrics] = useState<any>(null);
  const [queue, setQueue] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [currentRole, setCurrentRole] = useState<string | null>(null);

  useEffect(() => {
    const role = sessionStorage.getItem('role');
    setCurrentRole(role);
    const userId = sessionStorage.getItem('userId');
    const orgId = sessionStorage.getItem('orgId');
    if (!userId || !orgId) return;
    fetch(`${API}/api/orgs/${orgId}/instance`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setInstance);
    fetch(`${API}/api/orgs/${orgId}/metrics`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setMetrics);
    fetch(`${API}/api/orgs/${orgId}/queue`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setQueue);
    if (role === 'team_admin' || role === 'super_admin') {
      fetch(`${API}/api/orgs/${orgId}/users`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setUsers);
    }
  }, []);

  const statusVariant: Record<string, 'default' | 'secondary' | 'destructive' | 'outline'> = {
    running: 'default',
    paused: 'secondary',
    tombstone: 'outline',
    creating: 'secondary',
    archived: 'outline',
  };

  const cpuLimit = metrics?.cpuLimit || instance?.cpuLimit || 1;
  const memLimit = metrics?.memoryLimit || instance?.memoryLimit || 512;
  const cpuPercent = cpuLimit > 0 ? ((metrics?.cpuPercent ?? 0) / cpuLimit) * 100 : 0;
  const memPercent = memLimit > 0 ? ((metrics?.memoryUsedMB ?? 0) / memLimit) * 100 : 0;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">团队仪表盘</h1>

      <div className={`grid gap-4 mb-8 ${currentRole === 'member' ? 'grid-cols-2' : 'grid-cols-3'}`}>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">实例状态</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-3">
              <Badge variant={statusVariant[metrics?.status || instance?.status] || 'outline'} className="text-base px-3 py-1">
                {metrics?.status || instance?.status || '未知'}
              </Badge>
            </div>
            <div className="text-xs text-muted-foreground mt-2">
              CPU: {cpuLimit}核 / 内存: {memLimit}MB
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm text-muted-foreground">排队队列</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-orange-500">{queue?.queueLength || 0}</div>
            <div className="text-xs text-muted-foreground mt-1">
              预计等待: {queue?.estimatedWaitMs ? `${Math.round(queue.estimatedWaitMs / 1000)}s` : '-'}
            </div>
          </CardContent>
        </Card>
        {(currentRole === 'team_admin' || currentRole === 'super_admin') && (
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">团队成员</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-blue-600">{users.length}</div>
              <div className="text-xs text-muted-foreground mt-1">{users.filter(u => u.status === 'active').length} 活跃</div>
            </CardContent>
          </Card>
        )}
      </div>

      {/* Instance Resource Details */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="text-lg">实例资源</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-5">
            <ResourceBar
              label="CPU"
              percent={cpuPercent}
              used={metrics?.cpuPercent ?? 0}
              limit={cpuLimit}
              unit="核"
              color="bg-blue-500"
            />
            <ResourceBar
              label="内存"
              percent={memPercent}
              used={metrics?.memoryUsedMB ?? 0}
              limit={memLimit}
              unit="MB"
              color="bg-rose-500"
            />
          </div>
        </CardContent>
      </Card>

      {(currentRole === 'team_admin' || currentRole === 'super_admin') && (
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
                </TableRow>
              </TableHeader>
              <TableBody>
                {users.map(u => (
                  <TableRow key={u.id}>
                    <TableCell className="font-medium">{u.displayName}</TableCell>
                    <TableCell>{u.email}</TableCell>
                    <TableCell><Badge variant={u.role === 'team_admin' ? 'default' : 'secondary'}>{u.role}</Badge></TableCell>
                    <TableCell><Badge variant={u.status === 'active' ? 'default' : 'secondary'}>{u.status}</Badge></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
