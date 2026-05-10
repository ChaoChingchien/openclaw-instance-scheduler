'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Send, Clock, Plus, MessageSquare } from 'lucide-react';

const API = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3001';

interface SessionItem {
  id: string;
  title: string;
  messageCount: number;
  createdAt: string;
  updatedAt: string;
}

interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  createdAt: string;
}

interface QueueInfo {
  queueLength: number;
  estimatedWaitMs: number;
  items: { id: string; message: string; status: string }[];
}

function formatCodeBlocks(text: string): React.ReactNode[] {
  const parts = text.split(/(```[\s\S]*?```)/g);
  return parts.map((part, i) => {
    if (part.startsWith('```') && part.endsWith('```')) {
      const inner = part.slice(3, -3);
      const langEnd = inner.indexOf('\n');
      const lang = langEnd > 0 ? inner.slice(0, langEnd).trim() : '';
      const code = langEnd > 0 ? inner.slice(langEnd + 1) : inner;
      return (
        <pre key={i} className="bg-gray-900 text-gray-100 rounded-lg p-3 my-2 overflow-x-auto text-xs">
          {lang && <div className="text-gray-400 text-xs mb-1">{lang}</div>}
          <code>{code}</code>
        </pre>
      );
    }
    // Render plain text with line breaks
    return (
      <span key={i}>
        {part.split('\n').map((line, li) => (
          <span key={li}>
            {li > 0 && <br />}
            {line}
          </span>
        ))}
      </span>
    );
  });
}

export default function ChatPage() {
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [queue, setQueue] = useState<QueueInfo | null>(null);
  const [messageInput, setMessageInput] = useState('');
  const [loadingSessions, setLoadingSessions] = useState(true);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [sending, setSending] = useState(false);
  const chatEnd = useRef<HTMLDivElement>(null);

  const userId = typeof window !== 'undefined' ? sessionStorage.getItem('userId') : null;
  const orgId = typeof window !== 'undefined' ? sessionStorage.getItem('orgId') : null;

  const hasAutoSelected = useRef(false);

  // Load sessions
  const loadSessions = useCallback(async () => {
    if (!userId) return;
    setLoadingSessions(true);
    try {
      const res = await fetch(`${API}/api/sessions`, { headers: { 'x-user-id': userId } });
      if (res.ok) {
        const data: SessionItem[] = await res.json();
        setSessions(data);
        // Auto-select first session on initial load only
        if (!hasAutoSelected.current && data.length > 0) {
          hasAutoSelected.current = true;
          setActiveSessionId(data[0].id);
        }
      }
    } catch {} finally {
      setLoadingSessions(false);
    }
  }, [userId]);

  // Load messages for active session
  const loadMessages = useCallback(async (sessionId: string) => {
    if (!userId) return;
    setLoadingMessages(true);
    try {
      const res = await fetch(`${API}/api/sessions/${sessionId}/messages`, {
        headers: { 'x-user-id': userId },
      });
      if (res.ok) {
        setMessages(await res.json());
      }
    } catch {} finally {
      setLoadingMessages(false);
    }
  }, [userId]);

  // Create new session
  async function createSession() {
    if (!userId) return;
    try {
      const res = await fetch(`${API}/api/sessions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
        body: JSON.stringify({ title: '新对话' }),
      });
      if (res.ok) {
        const session: SessionItem = await res.json();
        setSessions(prev => [session, ...prev]);
        setActiveSessionId(session.id);
      }
    } catch {}
  }

  // Send message
  async function sendMessage() {
    if (!messageInput.trim() || !userId || !orgId || sending) return;
    const text = messageInput;
    setMessageInput('');
    setSending(true);

    try {
      const res = await fetch(`${API}/api/orgs/${orgId}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-user-id': userId },
        body: JSON.stringify({ message: text, sessionId: activeSessionId }),
      });
      if (res.ok) {
        const data = await res.json();
        // If a new session was created, update list
        if (data.sessionId && !sessions.find(s => s.id === data.sessionId)) {
          setActiveSessionId(data.sessionId);
          loadSessions();
        }
        // Reload messages to show the user message
        if (data.sessionId) {
          loadMessages(data.sessionId);
        } else if (activeSessionId) {
          loadMessages(activeSessionId);
        }
      }
    } catch {} finally {
      setSending(false);
    }
  }

  // Initial load of sessions
  useEffect(() => {
    loadSessions();
  }, [loadSessions]);

  // Load messages when active session changes
  useEffect(() => {
    if (activeSessionId) {
      loadMessages(activeSessionId);
    } else {
      setMessages([]);
    }
  }, [activeSessionId, loadMessages]);

  // Reload sessions after sending (messageCount changes)
  useEffect(() => {
    if (!activeSessionId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API}/api/sessions/${activeSessionId}/messages`, {
          headers: { 'x-user-id': userId! },
        });
        if (res.ok) {
          const msgs: ChatMessage[] = await res.json();
          if (msgs.length !== messages.length) {
            setMessages(msgs);
            // Also refresh session list to update messageCount
            loadSessions();
          }
        }
      } catch {}
    }, 2000);
    return () => clearInterval(interval);
  }, [activeSessionId, userId, messages.length, loadSessions]);

  // Poll queue status every 2s
  useEffect(() => {
    if (!userId || !orgId) return;
    const interval = setInterval(async () => {
      try {
        const res = await fetch(`${API}/api/orgs/${orgId}/queue`, { headers: { 'x-user-id': userId } });
        if (res.ok) setQueue(await res.json());
      } catch {}
    }, 2000);
    return () => clearInterval(interval);
  }, [userId, orgId]);

  // Auto-scroll to bottom
  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const activeSession = sessions.find(s => s.id === activeSessionId);

  return (
    <div className="flex h-[calc(100vh-120px)] gap-4">
      {/* Session Sidebar */}
      <Card className="w-64 shrink-0 flex flex-col">
        <CardHeader className="pb-3 border-b">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm">对话列表</CardTitle>
            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={createSession} title="新建对话">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
        <CardContent className="flex-1 overflow-y-auto p-2 space-y-1">
          {loadingSessions ? (
            <div className="text-center text-muted-foreground text-xs py-4">加载中...</div>
          ) : sessions.length === 0 ? (
            <div className="text-center text-muted-foreground text-xs py-4">暂无对话</div>
          ) : (
            sessions.map(s => (
              <button
                key={s.id}
                onClick={() => setActiveSessionId(s.id)}
                className={`w-full text-left px-3 py-2 rounded-lg text-sm flex items-center gap-2 transition-colors ${
                  s.id === activeSessionId
                    ? 'bg-primary text-primary-foreground'
                    : 'hover:bg-muted text-foreground'
                }`}
              >
                <MessageSquare className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate flex-1">{s.title}</span>
                <span className="text-xs opacity-60">{s.messageCount}</span>
              </button>
            ))
          )}
        </CardContent>
      </Card>

      {/* Main Chat Area */}
      <div className="flex-1 flex flex-col">
        <Card className="flex-1 flex flex-col mb-4">
          <CardHeader className="pb-3 border-b">
            <CardTitle className="text-base flex items-center gap-2">
              {activeSession ? (
                <span className="truncate">{activeSession.title}</span>
              ) : (
                <span className="text-muted-foreground">选择或创建一个对话</span>
              )}
              <Badge variant={queue?.queueLength > 0 ? 'secondary' : 'default'} className="ml-auto">
                {queue?.queueLength > 0 ? `${queue.queueLength} 排队中` : '空闲'}
              </Badge>
            </CardTitle>
          </CardHeader>
          <CardContent className="flex-1 overflow-y-auto p-4 space-y-4">
            {loadingMessages ? (
              <div className="text-center text-muted-foreground py-8">加载消息中...</div>
            ) : messages.length === 0 ? (
              <div className="text-center text-muted-foreground py-8">
                {activeSession ? '暂无消息，发送第一条消息开始对话' : '请选择或创建一个对话'}
              </div>
            ) : (
              messages.map(msg => (
                <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[75%] rounded-lg px-4 py-2 text-sm ${
                    msg.role === 'user'
                      ? 'bg-primary text-primary-foreground'
                      : msg.role === 'system'
                      ? 'bg-yellow-100 text-yellow-800 border border-yellow-200'
                      : 'bg-muted text-foreground'
                  }`}>
                    {msg.role !== 'user' && (
                      <div className="text-xs font-semibold mb-1 opacity-60">
                        {msg.role === 'assistant' ? 'AI' : '系统'}
                      </div>
                    )}
                    <div className="break-words">{formatCodeBlocks(msg.content)}</div>
                  </div>
                </div>
              ))
            )}
            <div ref={chatEnd} />
          </CardContent>
        </Card>

        <div className="flex gap-2">
          <Input
            value={messageInput}
            onChange={e => setMessageInput(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !e.shiftKey && sendMessage()}
            placeholder={activeSession ? '输入消息...' : '请先创建或选择一个对话'}
            disabled={!activeSession || sending}
          />
          <Button onClick={sendMessage} disabled={!activeSession || sending || !messageInput.trim()}>
            <Send className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Queue Status Panel */}
      <Card className="w-72 shrink-0">
        <CardHeader>
          <CardTitle className="text-sm flex items-center gap-2"><Clock className="h-4 w-4" />排队状态</CardTitle>
        </CardHeader>
        <CardContent>
          {queue ? (
            <>
              <div className="text-center mb-4">
                <div className={`text-4xl font-bold ${queue.queueLength > 0 ? 'text-orange-500' : 'text-green-500'}`}>
                  {queue.queueLength}
                </div>
                <div className="text-xs text-muted-foreground mt-1">
                  {queue.queueLength > 0 ? `约 ${Math.round(queue.estimatedWaitMs / 1000)}s` : '队列为空'}
                </div>
              </div>
              <div className="space-y-2">
                {queue.items.filter((i: any) => i.status === 'queued').slice(0, 5).map((item: any, i: number) => (
                  <div key={item.id} className="text-xs p-2 bg-muted rounded">
                    <span className="text-muted-foreground">#{i + 1}</span> {item.message.slice(0, 25)}...
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="text-center text-muted-foreground text-sm">加载中...</div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
