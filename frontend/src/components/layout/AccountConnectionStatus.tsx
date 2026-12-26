import { useEffect, useState } from 'react';
import { getChatSocket, isChatSocketAuthenticated } from '@/services/chat-socket.service';

type ConnectionStatus = 'connecting' | 'online' | 'offline';

export function AccountConnectionStatus({ userId }: { userId?: string }) {
  const token = localStorage.getItem('token');
  const [connection, setConnection] = useState<{ userId?: string; token: string | null; status: ConnectionStatus }>({ token: null, status: 'connecting' });

  useEffect(() => {
    if (!userId || !token) return;
    const socket = getChatSocket();
    const update = (status: ConnectionStatus) => {
      if (localStorage.getItem('token') === token) setConnection({ userId, token, status });
    };
    const refresh = () => update(!navigator.onLine ? 'offline' : isChatSocketAuthenticated(socket, userId) ? 'online' : socket.active ? 'connecting' : 'offline');
    const disconnected = () => update('offline');
    const authenticated = (payload: { userId?: string }) => update(payload?.userId === userId && navigator.onLine ? 'online' : 'offline');
    const reconnect = () => {
      if (navigator.onLine && !socket.connected && !socket.active) socket.connect();
      refresh();
    };
    refresh();
    socket.on('connected', authenticated);
    socket.on('disconnect', disconnected);
    socket.on('connect_error', disconnected);
    window.addEventListener('offline', disconnected);
    window.addEventListener('online', reconnect);
    window.addEventListener('focus', reconnect);
    return () => {
      socket.off('connected', authenticated);
      socket.off('disconnect', disconnected);
      socket.off('connect_error', disconnected);
      window.removeEventListener('offline', disconnected);
      window.removeEventListener('online', reconnect);
      window.removeEventListener('focus', reconnect);
    };
  }, [userId, token]);

  if (!userId || !token) return null;
  const status = connection.userId === userId && connection.token === token ? connection.status : 'connecting';
  const label = status === 'online' ? 'Đang trực tuyến' : status === 'offline' ? 'Mất kết nối' : 'Đang kết nối';
  return <span role="status" aria-label={`Trạng thái tài khoản: ${label}`} data-account-connection={status}
    className="hidden h-7 items-center gap-2 whitespace-nowrap rounded-full [.workspace-topbar_&]:rounded-none [.workspace-topbar_&]:h-8 [.workspace-topbar_&]:text-xs border border-[#D4AF70]/25 bg-black/25 backdrop-blur-xs px-3 text-[11px] font-medium text-[#EEDFC6] transition-colors lg:inline-flex shadow-xs">
    <span aria-hidden="true" className={`relative shrink-0 rounded-full ${status === 'online' ? 'size-2 bg-[#059669] ring-2 ring-[#10B981]/20 shadow-[0_0_8px_rgba(16,185,129,0.65)]' : status === 'connecting' ? 'size-1.5 bg-[#C59B58] motion-safe:animate-pulse' : 'size-1.5 bg-[#8C7A65]'}`}>
      {status === 'online' && <span className="pointer-events-none absolute -inset-px rounded-full border border-[#059669] bg-[#10B981]/30 motion-safe:animate-[ping_1.6s_ease-out_infinite] motion-reduce:hidden" />}
    </span>
    <span>{label}</span>
  </span>;
}
