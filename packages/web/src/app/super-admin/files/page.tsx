'use client';

import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { FolderOpen, FileText, Upload, ChevronRight, Home, Trash2 } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface FileEntry {
  name: string;
  path: string;
  size: number;
  mimeType: string;
  isDirectory: boolean;
  modifiedAt: string;
}

export default function SuperAdminFilesPage() {
  const [orgs, setOrgs] = useState<any[]>([]);
  const [selectedOrg, setSelectedOrg] = useState<string | null>(null);
  const [orgFiles, setOrgFiles] = useState<FileEntry[]>([]);
  const [orgShared, setOrgShared] = useState<FileEntry[]>([]);
  const [currentDir, setCurrentDir] = useState('/');
  const [breadcrumbs, setBreadcrumbs] = useState<string[]>(['/']);
  const [previewContent, setPreviewContent] = useState<{ name: string; content: string } | null>(null);
  const [uploadTarget, setUploadTarget] = useState<'shared' | 'user'>('shared');
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const userId = sessionStorage.getItem('userId');
    fetch(`${API}/api/orgs`, { headers: { 'x-user-id': userId! } }).then(r => r.json()).then(setOrgs);
  }, []);

  function loadFiles(orgId: string, dir: string = '/') {
    const userId = sessionStorage.getItem('userId');
    fetch(`${API}/api/orgs/${orgId}/files?path=${encodeURIComponent(dir)}&all=true`, { headers: { 'x-user-id': userId! } })
      .then(r => r.json()).then(data => {
        if (data.shared) setOrgShared(data.shared || []);
        if (data.files) setOrgFiles(data.files || []);
        if (data.users) {
          const all: FileEntry[] = [];
          for (const u of data.users) {
            all.push({ name: `users/${u.userId}/`, path: `/users/${u.userId}`, size: 0, mimeType: 'directory', isDirectory: true, modifiedAt: '' });
            for (const f of u.files || []) {
              all.push({ ...f, path: `/users/${u.userId}${f.path}` });
            }
          }
          setOrgFiles(all);
        }
      });
  }

  function selectOrg(orgId: string) {
    setSelectedOrg(orgId);
    setCurrentDir('/');
    setBreadcrumbs(['/']);
    loadFiles(orgId, '/');
    setPreviewContent(null);
  }

  function navigateTo(dir: string) {
    setCurrentDir(dir);
    const parts = dir.split('/').filter(Boolean);
    setBreadcrumbs(['/', ...parts]);
    if (selectedOrg) loadFiles(selectedOrg, dir);
    setPreviewContent(null);
  }

  async function openFile(file: FileEntry) {
    if (file.isDirectory) {
      navigateTo(file.path);
      return;
    }
    const userId = sessionStorage.getItem('userId');
    const filePath = file.path;
    const isShared = filePath.startsWith('/shared');
    const url = `${API}/api/orgs/${selectedOrg}/files/read?path=${encodeURIComponent(filePath)}${isShared ? '&shared=1' : ''}`;
    try {
      const res = await fetch(url, { headers: { 'x-user-id': userId! } });
      if (res.ok) {
        const text = await res.text();
        setPreviewContent({ name: file.name, content: text.slice(0, 5000) });
      }
    } catch {}
  }

  function handleUpload() {
    fileInputRef.current?.click();
  }

  async function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !selectedOrg) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(',')[1];
      const userId = sessionStorage.getItem('userId');
      const filePath = uploadTarget === 'shared' ? `/${file.name}` : `/${file.name}`;
      await fetch(`${API}/api/orgs/${selectedOrg}/files/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': userId! },
        body: JSON.stringify({ path: filePath, content: base64, isShared: uploadTarget === 'shared' }),
      });
      if (selectedOrg) loadFiles(selectedOrg, currentDir);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function deleteFile(filePath: string) {
    if (!confirm(`确定删除 ${filePath}？`)) return;
    const userId = sessionStorage.getItem('userId');
    await fetch(`${API}/api/orgs/${selectedOrg}/files?path=${encodeURIComponent(filePath)}`, {
      method: 'DELETE',
      headers: { 'x-user-id': userId! },
    });
    if (selectedOrg) loadFiles(selectedOrg, currentDir);
  }

  const displayFiles = currentDir === '/' ? [...orgShared.map(f => ({ ...f, path: `/shared${f.path}` })), ...orgFiles] : orgFiles;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-2">全局文件管理</h1>
      <p className="text-muted-foreground mb-6">超级管理员拥有全部团队的读写权限。</p>

      {/* Org selector */}
      <div className="flex gap-2 mb-6 flex-wrap">
        {orgs.map(org => (
          <Button key={org.id} variant={selectedOrg === org.id ? 'default' : 'outline'} size="sm" onClick={() => selectOrg(org.id)}>
            <FolderOpen className="h-4 w-4 mr-1" />{org.name}
          </Button>
        ))}
      </div>

      {selectedOrg && (
        <>
          {/* Toolbar */}
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2 text-sm">
              <Button variant="ghost" size="sm" onClick={() => navigateTo('/')}><Home className="h-4 w-4" /></Button>
              {breadcrumbs.map((crumb, i) => (
                <span key={i} className="flex items-center gap-1">
                  <ChevronRight className="h-3 w-3 text-muted-foreground" />
                  <button className="hover:underline text-muted-foreground hover:text-foreground" onClick={() => navigateTo(i === 0 ? '/' : '/' + breadcrumbs.slice(1, i + 1).join('/'))}>
                    {crumb}
                  </button>
                </span>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <select className="h-8 rounded border border-input bg-background px-2 text-xs" value={uploadTarget} onChange={e => setUploadTarget(e.target.value as any)}>
                <option value="shared">上传到 shared</option>
                <option value="user">上传到用户目录</option>
              </select>
              <Button size="sm" variant="outline" onClick={handleUpload}><Upload className="h-3 w-3 mr-1" />上传</Button>
              <input ref={fileInputRef} type="file" className="hidden" onChange={onFileSelected} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6">
            {/* File listing */}
            <Card>
              <CardContent className="p-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>名称</TableHead>
                      <TableHead>大小</TableHead>
                      <TableHead>修改时间</TableHead>
                      <TableHead>操作</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {displayFiles.length === 0 && (
                      <TableRow><TableCell colSpan={4} className="text-center text-muted-foreground">空目录</TableCell></TableRow>
                    )}
                    {displayFiles.map((f: any) => (
                      <TableRow key={f.path} className="cursor-pointer hover:bg-muted/50" onClick={() => openFile(f)}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            {f.isDirectory ? <FolderOpen className="h-4 w-4 text-blue-500" /> : <FileText className="h-4 w-4 text-muted-foreground" />}
                            <span className={f.path.startsWith('/shared') ? 'text-amber-600' : ''}>{f.name}{f.isDirectory ? '/' : ''}</span>
                          </div>
                        </TableCell>
                        <TableCell className="text-xs">{f.isDirectory ? '-' : f.size > 1024 ? `${(f.size / 1024).toFixed(1)} KB` : `${f.size} B`}</TableCell>
                        <TableCell className="text-xs">{f.modifiedAt ? new Date(f.modifiedAt).toLocaleString() : '-'}</TableCell>
                        <TableCell>
                          {!f.isDirectory && (
                            <Button variant="ghost" size="sm" className="text-red-500 h-6 w-6" onClick={e => { e.stopPropagation(); deleteFile(f.path); }}>
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Preview */}
            {previewContent && (
              <Card>
                <CardHeader className="py-3">
                  <CardTitle className="text-sm flex items-center gap-2">
                    <FileText className="h-4 w-4" />{previewContent.name}
                    <span className="text-xs text-muted-foreground font-normal">(预览前 5000 字符)</span>
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 overflow-x-auto text-xs max-h-96 overflow-y-auto">{previewContent.content}</pre>
                </CardContent>
              </Card>
            )}
          </div>
        </>
      )}
    </div>
  );
}
