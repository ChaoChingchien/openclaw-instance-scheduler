'use client';

import { useEffect, useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

function ResourceBar({ label, percent, used, total, unit, color }: {
  label: string;
  percent: number;
  used: number;
  total: number;
  unit: string;
  color: string;
}) {
  return (
    <div>
      <div className="flex justify-between text-sm mb-1">
        <span className="font-medium">{label}</span>
        <span className="text-muted-foreground">
          {used.toFixed(1)}{unit} / {total.toFixed(1)}{unit} ({percent.toFixed(1)}%)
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

export default function SuperAdminDashboard() {
  const [metrics, setMetrics] = useState<any>(null);
  const [orgs, setOrgs] = useState<any[]>([]);

  useEffect(() => {
    const userId = sessionStorage.getItem('userId');
    fetch(`${API}/api/system/metrics`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setMetrics);
    fetch(`${API}/api/orgs`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setOrgs);
  }, []);

  const statCards = [
    { title: '总团队', value: orgs.length, color: 'text-blue-600' },
    { title: '活跃实例', value: metrics?.instances?.running || 0, color: 'text-green-600' },
    { title: '暂停实例', value: metrics?.instances?.paused || 0, color: 'text-orange-500' },
    { title: '内存使用', value: `${metrics?.memory?.percent || 0}%`, color: 'text-rose-600' },
  ];

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">系统仪表盘</h1>
      <div className="grid grid-cols-4 gap-4 mb-8">
        {statCards.map(card => (
          <Card key={card.title}>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm text-muted-foreground">{card.title}</CardTitle>
            </CardHeader>
            <CardContent>
              <div className={`text-3xl font-bold ${card.color}`}>{card.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* System Resource Details */}
      <Card className="mb-8">
        <CardHeader>
          <CardTitle className="text-lg">系统资源详情</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-5">
            <ResourceBar
              label="CPU"
              percent={metrics?.cpu?.totalPercent ?? 0}
              used={metrics?.cpu?.totalPercent ?? 0}
              total={100}
              unit="%"
              color="bg-blue-500"
            />
            <ResourceBar
              label="内存"
              percent={metrics?.memory?.percent ?? 0}
              used={metrics?.memory?.usedMB ?? 0}
              total={metrics?.memory?.totalMB ?? 8192}
              unit="MB"
              color="bg-rose-500"
            />
            <ResourceBar
              label="磁盘"
              percent={metrics?.disk?.percent ?? 0}
              used={metrics?.disk?.usedGB ?? 0}
              total={metrics?.disk?.totalGB ?? 100}
              unit="GB"
              color="bg-emerald-500"
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">所有团队</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>团队名称</TableHead>
                <TableHead>状态</TableHead>
                <TableHead>Slug</TableHead>
                <TableHead>成员上限</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orgs.map(org => (
                <TableRow key={org.id}>
                  <TableCell className="font-medium">{org.name}</TableCell>
                  <TableCell>
                    <Badge variant={org.status === 'active' ? 'default' : 'secondary'}>
                      {org.status === 'active' ? '正常' : '禁用'}
                    </Badge>
                  </TableCell>
                  <TableCell>{org.slug}</TableCell>
                  <TableCell>{org.maxMembers}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
