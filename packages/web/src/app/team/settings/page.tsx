'use client';

import { useEffect, useState, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Save, Key, Cpu, CheckCircle, XCircle, Loader2 } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

const MODEL_OPTIONS = [
  { value: 'claude-sonnet-4-6', label: 'Claude Sonnet 4.6' },
  { value: 'claude-opus-4-6', label: 'Claude Opus 4.6' },
  { value: 'claude-haiku-4-5', label: 'Claude Haiku 4.5' },
];

export default function TeamSettingsPage() {
  const [apiKey, setApiKey] = useState('');
  const [model, setModel] = useState('claude-sonnet-4-6');
  const [cpuLimit, setCpuLimit] = useState(1);
  const [memoryLimit, setMemoryLimit] = useState(512);
  const [saved, setSaved] = useState(false);
  const [byokConfigured, setByokConfigured] = useState<boolean | null>(null);
  const [byokSaved, setByokSaved] = useState(false);
  const [verifyResult, setVerifyResult] = useState<'idle' | 'verifying' | 'valid' | 'invalid'>('idle');
  const [verifyError, setVerifyError] = useState('');

  useEffect(() => {
    const role = sessionStorage.getItem('role');
    if (role !== 'team_admin' && role !== 'super_admin') {
      window.location.href = '/team';
      return;
    }
    const userId = sessionStorage.getItem('userId');
    const orgId = sessionStorage.getItem('orgId');

    // Fetch instance settings
    fetch(`${API}/api/orgs/${orgId}/instance`, { headers: { 'x-user-id': userId! } })
      .then(r => r.json()).then(data => {
        if (data.cpuLimit) setCpuLimit(data.cpuLimit);
        if (data.memoryLimit) setMemoryLimit(data.memoryLimit);
        if (data.model) setModel(data.model);
      });

    // Fetch BYOK status
    fetch(`${API}/api/orgs/${orgId}/byok`, { headers: { 'x-user-id': userId! } })
      .then(r => r.json()).then(data => {
        setByokConfigured(data.configured);
        if (data.model) setModel(data.model);
      });
  }, []);

  const getHeaders = useCallback(() => {
    const userId = sessionStorage.getItem('userId');
    return { 'Content-Type': 'application/json', 'x-user-id': userId! };
  }, []);

  const getOrgId = useCallback(() => {
    return sessionStorage.getItem('orgId');
  }, []);

  async function saveByok() {
    setByokSaved(false);
    const orgId = getOrgId();
    await fetch(`${API}/api/orgs/${orgId}/byok`, {
      method: 'PUT',
      headers: getHeaders(),
      body: JSON.stringify({ apiKey, model }),
    });
    setByokSaved(true);
    setByokConfigured(true);
    setTimeout(() => setByokSaved(false), 2000);
  }

  async function verifyByok() {
    setVerifyResult('verifying');
    setVerifyError('');
    const orgId = getOrgId();
    try {
      const res = await fetch(`${API}/api/orgs/${orgId}/byok/verify`, {
        method: 'POST',
        headers: getHeaders(),
      });
      const data = await res.json();
      setVerifyResult(data.valid ? 'valid' : 'invalid');
      if (!data.valid && data.error) setVerifyError(data.error);
    } catch {
      setVerifyResult('invalid');
      setVerifyError('Network error');
    }
  }

  async function updateResources() {
    const orgId = getOrgId();
    await fetch(`${API}/api/orgs/${orgId}/instance/resources`, {
      method: 'POST',
      headers: getHeaders(),
      body: JSON.stringify({ cpuLimit, memoryLimit }),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  }

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">团队设置</h1>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Key className="h-4 w-4" />API Key 配置 (BYOK)
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Status indicator */}
            <div className="flex items-center gap-2 text-sm">
              <span className="text-muted-foreground">状态：</span>
              {byokConfigured === null ? (
                <span className="text-muted-foreground">检测中...</span>
              ) : byokConfigured ? (
                <span className="flex items-center gap-1 text-green-600">
                  <CheckCircle className="h-4 w-4" /> 已配置
                </span>
              ) : (
                <span className="flex items-center gap-1 text-muted-foreground">
                  <XCircle className="h-4 w-4" /> 未配置
                </span>
              )}
            </div>

            <div>
              <label className="text-sm text-muted-foreground block mb-1">LLM API Key</label>
              <Input
                type="password"
                value={apiKey}
                onChange={e => setApiKey(e.target.value)}
                placeholder="sk-..."
              />
            </div>

            <div>
              <label className="text-sm text-muted-foreground block mb-1">模型选择</label>
              <select
                className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                value={model}
                onChange={e => setModel(e.target.value)}
              >
                {MODEL_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div className="flex gap-2">
              <Button onClick={saveByok} disabled={!apiKey}>
                {byokSaved ? (
                  <>已保存</>
                ) : (
                  <><Save className="h-4 w-4 mr-2" />保存 Key</>
                )}
              </Button>
              <Button
                variant="outline"
                onClick={verifyByok}
                disabled={!byokConfigured && !apiKey}
              >
                {verifyResult === 'verifying' ? (
                  <><Loader2 className="h-4 w-4 mr-2 animate-spin" />验证中</>
                ) : verifyResult === 'valid' ? (
                  <><CheckCircle className="h-4 w-4 mr-2 text-green-600" />有效</>
                ) : (
                  <>验证</>
                )}
              </Button>
            </div>

            {verifyResult === 'invalid' && verifyError && (
              <p className="text-sm text-red-500">{verifyError}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2"><Cpu className="h-4 w-4" />资源限制</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-sm text-muted-foreground block mb-2">CPU 限制: {cpuLimit} 核</label>
              <input type="range" min="0.5" max="8" step="0.5" value={cpuLimit}
                     onChange={e => setCpuLimit(parseFloat(e.target.value))} className="w-full" />
            </div>
            <div>
              <label className="text-sm text-muted-foreground block mb-2">内存限制: {memoryLimit} MB</label>
              <input type="range" min="256" max="8192" step="256" value={memoryLimit}
                     onChange={e => setMemoryLimit(parseInt(e.target.value))} className="w-full" />
            </div>
            <Button onClick={updateResources} variant={saved ? 'default' : 'secondary'}>
              {saved ? '已更新' : <><Save className="h-4 w-4 mr-2" />更新资源限制</>}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
