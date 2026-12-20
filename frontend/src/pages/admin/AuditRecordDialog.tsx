import { useEffect, useState } from 'react';
import { Check, Clock, Copy, ExternalLink, FileText, History, Info, Layers, UserRound } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { auditService, type AuditLogItem } from '@/services/audit.service';
import { auditActivity, auditFacts, getRoleLabel } from './auditBusiness';
import { toast } from '@/utils/toast';
import { handleAvatarImageError } from '@/utils/image-fallback.utils';
import '@/components/admin/partner-dossier.css';

const severity = { INFO:'Thông thường', WARN:'Cần lưu ý', CRITICAL:'Khẩn cấp' };
const dateTime = (value:string) => new Date(value).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'});

function RelatedActivity({log}:{log:AuditLogItem}) {
  const [items,setItems] = useState<AuditLogItem[]>();
  const [failed,setFailed] = useState(false);
  const [attempt,setAttempt] = useState(0);
  useEffect(() => {
    let current = true;
    setFailed(false);
    auditService.getAuditLogs({action:log.action,page:1,limit:11})
      .then(result => {
        if (current) setItems(result.items.filter(row=>row.id !== log.id).slice(0,10));
      })
      .catch(()=>{ if (current) setFailed(true); });
    return () => { current=false; };
  }, [log.id, log.action, attempt]);
  if (failed) return <p role="alert">Không tải được lịch sử. <button onClick={()=>setAttempt(n=>n+1)}>Thử lại</button></p>;
  if (!items) return <p role="status">Đang tải lịch sử…</p>;
  if (!items.length) return <p>Chưa có hoạt động khác cùng loại.</p>;
  return <>
    <small>Tối đa 10 hoạt động khác gần nhất cùng loại trên toàn hệ thống</small>
    <ol className="pd-timeline">{items.map(row => {
      const data = auditFacts(row);
      return <li key={row.id}>
        <Clock size={18}/>
        <div className="pd-log-heading"><strong>{auditActivity(row)}</strong><time>{dateTime(row.createdAt)}</time></div>
        <div className="pd-reviewer">{[row.actor.name,data.sku,data.facts.get('Cửa hàng'),data.outcome].filter(Boolean).join(' · ')}</div>
      </li>;
    })}</ol>
  </>;
}

type Props = { log:AuditLogItem; category:string; onClose:()=>void };

export function AuditRecordDialog({log,category,onClose}:Props) {
  const [history,setHistory] = useState(false);
  const [copied,setCopied] = useState(false);
  const { facts, sku, outcome } = auditFacts(log);
  const name = auditActivity(log);
  const level = severity[log.severity] || severity.INFO;
  const role = getRoleLabel(log.actor.role);
  const automated = log.actor.role === 'SYSTEM';
  const summary = [
    ['Hoạt động', name], ['Nhóm hoạt động', category],
    ['Kết quả', outcome || 'Đã ghi nhận hoạt động'], ['Mức độ', level],
  ];
  const copy = async () => {
    const rows = [['Người thực hiện',log.actor.name],['Thời gian Việt Nam',dateTime(log.createdAt)],...summary,...facts];
    try {
      await navigator.clipboard.writeText(rows.map(([k,v])=>k+' · '+v).join('\n'));
      setCopied(true);
    } catch { toast.error('Không thể sao chép nhật ký.'); }
  };
  return <Modal isOpen stickyHeader maxWidth="4xl" className="pd-dialog audit-record"
    bodyClassName="pd-body" icon={<FileText size={20}/>} title="Chi tiết nhật ký" onClose={onClose}
    belowHeader={<>
      <button type="button" className="pd-history" aria-label="Sao chép thông tin nhật ký" onClick={copy}>
        {copied ? <Check size={16}/> : <Copy size={16}/>}{copied ? 'Đã sao chép' : 'Sao chép thông tin'}
      </button>
      <div className="pd-person">
        <span className="audit-avatar">
          {log.actor.avatarUrl ? <img src={log.actor.avatarUrl} onError={handleAvatarImageError} alt=""/> : <UserRound size={22}/>}
        </span>
        <div><strong>{log.actor.name}</strong><small>{automated ? 'Tự động ghi nhận' : [role,log.actor.email].filter(Boolean).join(' · ')}</small></div>
        <div><b>{dateTime(log.createdAt)}</b><small>Giờ Việt Nam</small></div>
      </div>
      <div className="pd-tabs" role="group" aria-label="Nội dung nhật ký">
        <button aria-pressed={!history} onClick={()=>setHistory(false)}><FileText size={16}/>Thông tin hoạt động</button>
        <button aria-pressed={history} onClick={()=>setHistory(true)}><History size={16}/>Lịch sử cùng loại</button>
      </div>
    </>}
    footer={sku && <div className="pd-actions">
      <a className="audit-product" href={'/products/'+encodeURIComponent(sku)} target="_blank" rel="noopener noreferrer">
        Xem sản phẩm <ExternalLink size={16}/>
      </a>
    </div>}>
    <div key={String(history)} className="pd-content">
      {history ? <RelatedActivity log={log}/> : <>
        <dl className="pd-fields">{summary.map(([label,value])=>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
        )}</dl>
        {facts.size > 0 && <section className="audit-facts">
          <h4><Layers size={16}/>{sku ? 'Thông tin sản phẩm' : 'Thông tin liên quan'}</h4>
          <dl className="pd-fields">{Array.from(facts,([label,value])=>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>
          )}</dl>
        </section>}
        {log.action === 'AI_FRAUD_FLAG' && <p className="audit-explanation"><Info size={16}/>Hệ thống phát hiện dấu hiệu cần xác minh. Chưa có kết luận vi phạm.</p>}
        {log.details?.input?.event === 'page_view' && log.action === 'HTTP_POST_PublicProductsController_trackAnalytics' &&
          <p className="audit-explanation"><Info size={16}/>Lượt xem cho biết trang sản phẩm đã được mở. Hoạt động này chưa xác nhận khách đã đặt hàng.</p>}
      </>}
    </div>
  </Modal>;
}
