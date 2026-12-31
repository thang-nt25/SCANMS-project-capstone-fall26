import type { ReactNode } from 'react';
import { CornerUpLeft } from 'lucide-react';
import type { ChatReply } from '@/types/chat.types';
import { ChatReplyQuote } from './ChatReplyQuote';
import { replyActionClass } from './chat-reply.styles';

export function ChatReplyFrame({ id, mine, quote, currentUserId, onReply, onLocate, children, enabled, footer }: {
  id: string; mine: boolean; quote?: ChatReply | null; currentUserId?: string;
  onReply: () => void; onLocate: (message: ChatReply) => void; children: ReactNode;
  enabled: boolean; footer?: ReactNode;
}) {
  return <div id={`floating-chat-message-${id}`} className={`min-w-0 space-y-1 ${mine ? 'text-right' : 'text-left'}`} onClick={event => {
    if ((event.target as HTMLElement).closest('button, a, video, input, [role="button"]') || window.getSelection()?.toString()) return;
    onReply();
  }}>
    {quote && <ChatReplyQuote message={quote} currentUserId={currentUserId} onLocate={() => onLocate(quote)} />}
    {children}
    <div className={footer ? `flex items-center gap-2 ${mine ? 'justify-end' : ''}` : 'contents'}>
    {footer}
    {enabled && <button type="button" className={replyActionClass} onClick={onReply} aria-label="Trả lời tin nhắn"><CornerUpLeft size={13} aria-hidden="true" />Trả lời</button>}
    </div>
  </div>;
}
