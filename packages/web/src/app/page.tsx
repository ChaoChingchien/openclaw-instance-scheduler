'use client';

import { useState, FormEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

export default function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isRegister, setIsRegister] = useState(false);
  const [orgName, setOrgName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    setError('');
    const endpoint = isRegister ? `${API}/api/auth/register` : `${API}/api/auth/login`;
    const body = isRegister
      ? { orgName, email, password, displayName }
      : { email, password };
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (res.ok) {
        sessionStorage.setItem('userId', data.userId);
        sessionStorage.setItem('orgId', data.orgId);
        sessionStorage.setItem('role', data.role);
        sessionStorage.setItem('displayName', data.displayName || displayName);
        window.location.href = data.role === 'super_admin' ? '/super-admin' : '/team';
      } else {
        setError(data.error);
      }
    } catch {
      setError('连接服务器失败');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100">
      <Card className="w-full max-w-md mx-4">
        <CardHeader className="text-center">
          <CardTitle className="text-2xl">OpenClaw 管理平台</CardTitle>
          <CardDescription>多租户 AI Agent 调度系统</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <Input
                placeholder="团队名称"
                value={orgName}
                onChange={e => setOrgName(e.target.value)}
                required
              />
            )}
            <Input
              placeholder="邮箱"
              type="email"
              value={email}
              onChange={e => setEmail(e.target.value)}
              required
            />
            <Input
              placeholder="密码"
              type="password"
              value={password}
              onChange={e => setPassword(e.target.value)}
              required
            />
            {isRegister && (
              <Input
                placeholder="显示名称"
                value={displayName}
                onChange={e => setDisplayName(e.target.value)}
              />
            )}
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? '处理中...' : isRegister ? '注册' : '登录'}
            </Button>
          </form>
          <div className="mt-4 text-center">
            <Button variant="link" onClick={() => { setIsRegister(!isRegister); setError(''); }}>
              {isRegister ? '已有账号？登录' : '没有账号？注册'}
            </Button>
          </div>
          <div className="mt-6 border-t pt-4">
            <p className="text-xs text-muted-foreground text-center mb-2">演示账号</p>
            <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
              <div className="p-2 bg-muted rounded">
                <div className="font-medium">管理员</div>
                <div>admin@openclaw.local</div>
                <div>admin123</div>
              </div>
              <div className="p-2 bg-muted rounded">
                <div className="font-medium">演示</div>
                <div>demo@openclaw.local</div>
                <div>demo123</div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
