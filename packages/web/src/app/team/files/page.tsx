'use client';

import { useEffect, useState, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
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

export default function TeamFilesPage() {
  const [userFiles, setUserFiles] = useState<FileEntry[]>([]);
  const [sharedFiles, setSharedFiles] = useState<FileEntry[]>([]);
  const [currentDir, setCurrentDir] = useState('/');
  const [previewContent, setPreviewContent] = useState<{ name: string; content: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploadTarget, setUploadTarget] = useState<'shared' | 'user'>('shared');

  useEffect(() => { loadFiles(); }, []);

  async function loadFiles(dir: string = '/') {
    const userId = sessionStorage.getItem('userId');
    const orgId = sessionStorage.getItem('orgId');
    if (!userId || !orgId) return;
    const res = await fetch(`${API}/api/orgs/${orgId}/files?path=${encodeURIComponent(dir)}`, { headers: { 'x-user-id': userId } });
    if (res.ok) {
      const data = await res.json();
      setUserFiles(data.files || []);
      setSharedFiles(data.shared || []);
    }
  }

  async function openFile(file: FileEntry) {
    if (file.isDirectory) return;
    const userId = sessionStorage.getItem('userId');
    const orgId = sessionStorage.getItem('orgId');
    const url = `${API}/api/orgs/${orgId}/files/read?path=${encodeURIComponent(file.path)}`;
    try {
      const res = await fetch(url, { headers: { 'x-user-id': userId! } });
      if (res.ok) {
        const text = await res.text();
        setPreviewContent({ name: file.name, content: text.slice(0, 5000) });
      }
    } catch {}
  }

  function handleUpload() { fileInputRef.current?.click(); }

  async function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      const base64 = (reader.result as string).split(',')[1];
      const userId = sessionStorage.getItem('userId');
      const orgId = sessionStorage.getItem('orgId');
      const filePath = `/${file.name}`;
      await fetch(`${API}/api/orgs/${orgId}/files/upload`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': userId! },
        body: JSON.stringify({ path: filePath, content: base64, isShared: uploadTarget === 'shared' }),
      });
      loadFiles(currentDir);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  }

  async function deleteFile(filePath: string) {
    if (!confirm(`确定删除 ${filePath}？`)) return;
    const userId = sessionStorage.getItem('userId');
    const orgId = sessionStorage.getItem('orgId');
    await fetch(`${API}/api/orgs/${orgId}/files?path=${encodeURIComponent(filePath)}`, {
      method: 'DELETE',
      headers: { 'x-user-id': userId! },
    });
    loadFiles(currentDir);
  }

  const allFiles = currentDir === '/'
    ? [...sharedFiles.map(f => ({ ...f, path: `/shared${f.path}` })), ...userFiles]
    : userFiles;

  return (
    <div>
      <h1 className="text-2xl font-bold mb-6">团队文件</h1>

      <div className="flex items-center justify-between mb-4">
        <div className="flex items-center gap-1 text-sm">
          <Button variant="ghost" size="sm" onClick={() => { setCurrentDir('/'); loadFiles('/'); }}>
            <Home className="h-4 w-4" />
          </Button>
          <span className="text-muted-foreground">/ workspace</span>
          {currentDir !== '/' && (
            <><ChevronRight className="h-3 w-3 text-muted-foreground" /><span className="text-muted-foreground">{currentDir}</span></>
          )}
        </div>
        <div className="flex items-center gap-2">
          <select className="h-8 rounded border border-input bg-background px-2 text-xs" value={uploadTarget} onChange={e => setUploadTarget(e.target.value as any)}>
            <option value="shared">上传到共享目录</option>
            <option value="user">上传到我的文件</option>
          </select>
          <Button size="sm" variant="outline" onClick={handleUpload}><Upload className="h-3 w-3 mr-1" />上传</Button>
          <input ref={fileInputRef} type="file" className="hidden" onChange={onFileSelected} />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6">
        <Card>
          <CardContent className="p-0">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>名称</TableHead>
                  <TableHead>位置</TableHead>
                  <TableHead>大小</TableHead>
                  <TableHead>修改时间</TableHead>
                  <TableHead>操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {allFiles.length === 0 && (
                  <TableRow><TableCell colSpan={5} className="text-center text-muted-foreground">空目录</TableCell></TableRow>
                )}
                {allFiles.map((f: any) => (
                  <TableRow key={f.path} className="cursor-pointer hover:bg-muted/50" onClick={() => openFile(f)}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        {f.isDirectory ? <FolderOpen className="h-4 w-4 text-blue-500" /> : <FileText className="h-4 w-4 text-muted-foreground" />}
                        <span>{f.name}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-xs">
                      <span className={f.path.startsWith('/shared') ? 'text-amber-600' : 'text-green-600'}>
                        {f.path.startsWith('/shared') ? '共享' : '我的文件'}
                      </span>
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

        {previewContent && (
          <Card>
            <CardHeader className="py-3">
              <CardTitle className="text-sm"><FileText className="h-4 w-4 inline mr-1" />{previewContent.name}</CardTitle>
            </CardHeader>
            <CardContent>
              <pre className="bg-slate-900 text-slate-100 rounded-lg p-4 overflow-x-auto text-xs max-h-96 overflow-y-auto">{previewContent.content}</pre>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
