import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, Inbox, RefreshCw, ChevronRight, Paperclip, Send, X } from 'lucide-react';
import api from '../../services/api';

const labels = {
  OPEN: 'Chờ tiếp nhận',
  ACTIVE: 'Đang xử lý',
  DONE: 'Đã giải quyết',
};
type Status = keyof typeof labels;
type Ticket = {
  id: string;
  subject: string;
  status: Status;
  updatedAt: string;
  owner: { fullName: string };
};
type Entry = {
  id: string;
  senderId: string;
  sender: { fullName: string };
  createdAt: string;
  body: string;
  status?: Status;
  mime?: string;
};
type Thread = Ticket & { ownerId: string; events: Entry[] };
const date = (s: string) =>
  new Date(s).toLocaleString('vi-VN', {
    dateStyle: 'short',
    timeStyle: 'short',
    timeZone: 'Asia/Ho_Chi_Minh',
  });
async function read<T>(path: string): Promise<T> {
  const result = await api.get<T>('/support' + path, {
    headers: { 'x-skip-cache': '1' },
  });
  return result.data;
}

function Evidence({ entry }: { entry: Entry }) {
  const [open, setOpen] = useState(false);
  const media = useQuery({
    queryKey: ['support-media', entry.id],
    queryFn: () => read<string>('/media/' + entry.id),
    enabled: open,
    retry: false,
    gcTime: 0,
    staleTime: Infinity,
  });
  const video = entry.mime?.startsWith('video/');
  if (!open)
    return (
      <button type="button" onClick={() => setOpen(true)} className="sc-text">
        Xem {video ? 'video' : 'ảnh'} minh chứng
      </button>
    );
  if (media.isError)
    return <button onClick={() => void media.refetch()}>Tải lại tệp</button>;
  if (!media.data) return <small>Đang tải tệp…</small>;
  const src = 'data:' + entry.mime + ';base64,' + media.data;
  return video ? (
    <video controls src={src} />
  ) : (
    <img src={src} alt="Ảnh minh chứng" />
  );
}

export function SupportRequests({
  staff,
  userId,
  create,
  initialId,
  onList,
}: {
  staff: boolean;
  userId: string;
  create: boolean;
  initialId: string;
  onList: (id: string) => void;
}) {
  const [id, setId] = useState(initialId);
  const [pages, setPages] = useState<string[]>(['']);
  const cursor = pages[pages.length - 1];
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [file, setFile] = useState<File>();
  const [preview, setPreview] = useState('');
  useEffect(() => {
    if (!file) { setPreview(''); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  function chooseFile(f?: File) {
    if (!f) return;
    const video = f.type.startsWith('video/');
    if (!['image/png','image/jpeg','video/mp4','video/webm'].includes(f.type) || !f.size || f.size > (video ? 20 : 5)*1024*1024) {
      setError('Tệp không hợp lệ. Chọn JPG, PNG tối đa 5 MB hoặc MP4, WebM tối đa 20 MB.');
      return;
    }
    setFile(f);
    setError('');
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const log = useRef<HTMLDivElement>(null);
  const list = useQuery({
    queryKey: ['support-list', userId, cursor],
    queryFn: () => read<Ticket[]>(cursor ? '?cursor=' + cursor : ''),
    enabled: !create && !id,
    refetchInterval: 8000,
    retry: 1,
  });
  const detail = useQuery({
    queryKey: ['support-thread', userId, id],
    queryFn: () => read<Thread>('/' + id),
    enabled: !!id,
    refetchInterval: (q) => (q.state.data?.status === 'DONE' ? false : 3000),
    retry: 1,
  });
  const ticket = detail.data;
  const nearEnd = useRef(true);
  useEffect(() => {
    if (log.current && nearEnd.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [ticket?.events.length, id]);

  async function send(status?: Status) {
    if (busy) return;
    setBusy(true);
    setError('');
    const data = new FormData();
    if (!id) data.append('subject', subject.trim());
    if (status) data.append('status', status);
    else {
      data.append('body', body.trim());
      if (file) data.append('file', file);
    }
    try {
      const result = await api.post<{ id: string }>(
        '/support' + (id ? '/' + id : ''),
        data,
        { headers: { 'Content-Type': 'multipart/form-data' } },
      );
      if (!status) {
        setBody('');
        setFile(undefined);
      }
      nearEnd.current = true;
      if (id) await detail.refetch();
      else {
        onList(result.data.id);
      }
    } catch (e) {
      setError(
        e instanceof Error ? e.message : 'Không gửi được. Vui lòng thử lại.',
      );
    } finally {
      setBusy(false);
    }
  }

  if (!create && !id)
    return (
      <section className="sc-history">
        <div className="sc-line">
          <strong>{staff ? 'Hộp thư vận hành' : 'Lịch sử yêu cầu'}</strong>
          <button className="sc-text" disabled={list.isFetching} onClick={() => void list.refetch()}>
            <RefreshCw size={15} className={list.isFetching ? "animate-spin" : ""}/> Làm mới
          </button>
        </div>
        {list.isError ? (
          <div className="sc-empty" role="alert">
            <strong>Chưa thể tải lịch sử yêu cầu</strong>
            <button type="button" className="sc-primary" disabled={list.isFetching} onClick={()=>void list.refetch()}>Thử lại</button>
          </div>
        ) : list.isPending ? (
          'Đang tải…'
        ) : !list.data.length ? (
          <div className="sc-empty">
            <Inbox size={36} strokeWidth={1.5} color="#B88E4F"/>
            <strong>Chưa có yêu cầu hỗ trợ</strong>
            <span>{staff ? 'Yêu cầu mới của khách hàng sẽ xuất hiện tại đây.' : 'Khi bạn gửi yêu cầu, phản hồi và trạng thái xử lý sẽ hiện ở đây.'}</span>
          </div>
        ) : (
          list.data.slice(0, 30).map((item) => (
            <button
              className="sc-item"
              key={item.id}
              onClick={() => {
                setId(item.id);
                nearEnd.current = true;
              }}
            >
              <span>
                <strong>{item.subject}</strong>
                <small>
                  {staff && item.owner.fullName + ' · '}#{item.id.slice(0, 8)} ·{' '}
                  {date(item.updatedAt)}
                </small>
              </span>
              <span className="sc-status">{labels[item.status]}</span>
              <ChevronRight size={16} />
            </button>
          ))
        )}
        {(pages.length > 1 || (list.data?.length ?? 0) > 30) && (
          <div className="sc-line">
            <button
              disabled={!cursor}
              onClick={() => setPages((p) => p.slice(0, -1))}
            >
              Trước
            </button>
            Trang {pages.length}
            <button
              disabled={(list.data?.length ?? 0) <= 30}
              onClick={() => setPages([...pages, list.data![29].id])}
            >
              Sau
            </button>
          </div>
        )}
      </section>
    );

  if (id && !ticket)
    return (
      <div className="sc-line">
        <button onClick={() => setId('')}>← Danh sách</button>
        {detail.isError ? 'Không tải được yêu cầu.' : 'Đang tải…'}
      </div>
    );
  return (
    <section className={id ? "sc-thread" : "sc-thread sc-create"}>
      {ticket && (
        <>
          <div className="sc-line">
            <button
              disabled={busy}
              aria-label="Quay lại danh sách"
              onClick={() => {
                setId('');
                setBody('');
                setFile(undefined);
                setError('');
              }}
            >
              <ArrowLeft size={18} />
            </button>
            <strong className="flex-1">
              {ticket.subject} · #{id.slice(0, 8)}
            </strong>
            <span className="sc-status">{labels[ticket.status]}</span>
          </div>
          {staff && ticket.status !== 'DONE' && (
            <div className="sc-line">
              {ticket.status === 'OPEN' ? (
                <button
                  disabled={busy}
                  className="sc-primary"
                  onClick={() => send('ACTIVE')}
                >
                  Tiếp nhận
                </button>
              ) : (
                <button
                  disabled={busy || !!body || !!file}
                  className="sc-text"
                  onClick={() => {
                    if (
                      window.confirm(
                        'Đánh dấu đã giải quyết và đóng cuộc trò chuyện?',
                      )
                    )
                      void send('DONE');
                  }}
                >
                  Đánh dấu đã giải quyết
                </button>
              )}
            </div>
          )}
          <div
            className="sc-log"
            ref={log}
            role="log"
            onScroll={(e) => {
              const n = e.currentTarget;
              nearEnd.current =
                n.scrollHeight - n.scrollTop - n.clientHeight < 60;
            }}
          >
            {ticket.events.map((entry) => (
              <div key={entry.id}>
                {entry.status && (
                  <div className="sc-event">
                    {labels[entry.status]} · {entry.sender.fullName} ·{' '}
                    {date(entry.createdAt)}
                  </div>
                )}
                {(entry.body || entry.mime) && (
                  <article className={entry.senderId === userId ? 'mine' : ''}>
                    <small>
                      {entry.senderId === ticket.ownerId
                        ? 'Khách hàng'
                        : 'Vận hành'}{' '}
                      · {entry.sender.fullName} · {date(entry.createdAt)}
                    </small>
                    <div className="whitespace-pre-wrap">{entry.body}</div>
                    {entry.mime && <Evidence entry={entry} />}
                  </article>
                )}
              </div>
            ))}
          </div>
          {detail.isError && <p role="alert">Mất kết nối. Đang thử lại…</p>}
        </>
      )}
      {ticket?.status === 'DONE' ? (
        <p>Yêu cầu đã đóng. Bạn vẫn có thể xem lại toàn bộ cuộc trò chuyện.</p>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
        >
          {!id && (
            <label>
              Tiêu đề
              <input
                required
                maxLength={120}
                placeholder="Ví dụ đơn hàng chưa được giao"
                value={subject}
                disabled={busy}
                onChange={(e) => setSubject(e.target.value)}
              />
            </label>
          )}
          <label>
            <span>{id ? 'Tin nhắn' : 'Mô tả vấn đề'}<span className='float-right text-xs font-normal text-[#7D715E]'>{body.length}/2.000</span></span>
            <textarea
              rows={id ? 2 : 4}
              maxLength={2000}
              disabled={busy}
              placeholder={
                id
                  ? 'Nhắn với ' +
                    (staff ? 'khách hàng' : 'bộ phận vận hành') +
                    '…'
                  : 'Nêu mã đơn nếu có và nội dung cần hỗ trợ. Không gửi mật khẩu hoặc mã OTP.'
              }
              value={body}
              onChange={(e) => setBody(e.target.value)}
            />
          </label>
          <div className="sc-proof" onDragOver={e=>e.preventDefault()} onDrop={e=>{
            e.preventDefault();
            if (busy) return;
            if (e.dataTransfer.files.length !== 1) {setError('Mỗi lần chỉ gửi một tệp.');return;}
            chooseFile(e.dataTransfer.files[0]);
          }}>
            {file && preview ? file.type.startsWith('video/') ?
              <video src={preview} controls preload="metadata" aria-label="Video đã chọn"/> :
              <img src={preview} alt="Ảnh đã chọn"/> : <Paperclip size={22} color="#B88E4F"/>}
            <div className="min-w-0 flex-1">
              <strong className="block truncate" title={file?.name}>{file?.name || 'Ảnh hoặc video minh chứng'}</strong>
              <small>{file ? (file.size/1048576).toLocaleString('vi-VN',{maximumFractionDigits:2})+' MB · Chưa gửi' : 'Kéo thả một tệp · JPG, PNG ≤ 5 MB · MP4, WebM ≤ 20 MB'}</small>
            </div>
            <label className="sc-file">{file?'Đổi tệp':'Chọn tệp'}
              <input type="file" disabled={busy} accept="image/png,image/jpeg,video/mp4,video/webm" onChange={e=>{chooseFile(e.target.files?.[0]);e.target.value='';}}/>
            </label>
            {file && <button type="button" aria-label="Xóa tệp" disabled={busy} onClick={()=>{setFile(undefined);setError('')}}><X size={18}/></button>}
          </div>
          <div className="sc-line">
            <small>{!id && !subject.trim() ? 'Nhập tiêu đề để gửi yêu cầu.' : !body.trim() && !file ? 'Nhập nội dung hoặc chọn tệp.' : 'Mỗi lần gửi tối đa một tệp.'}</small>
            <button
              type="submit"
              className="sc-primary"
              disabled={
                busy || (!id && !subject.trim()) || (!body.trim() && !file)
              }
            >
              <Send size={16} />
              {busy ? 'Đang gửi…' : id ? 'Gửi' : 'Gửi yêu cầu'}
            </button>
          </div>
        </form>
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
