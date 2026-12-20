import { CalendarDays, Clock3, History, Megaphone, Store } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { OversightPager } from './OversightLayout';

export const recordsPerPage = 2;

const localTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short', timeStyle: 'short', timeZone: 'Asia/Ho_Chi_Minh',
});

type Entry = {
  id: string;
  title?: string;
  store?: string;
  status: string;
  rejected?: boolean;
  actor?: string;
  start: string;
  end?: string;
};

type Props = {
  schedule?: boolean;
  rows: Entry[];
  page: number;
  total: number;
  loading: boolean;
  failed: boolean;
  retry: () => void;
  onPage: (page: number) => void;
  onClose: () => void;
};

export function PlacementRecords({ schedule, rows, page, total, loading, failed, retry, onPage, onClose }: Props) {
  const title = schedule ? 'Lịch hiển thị quảng bá' : 'Nhật ký xét duyệt quảng bá';
  const Icon = schedule ? CalendarDays : History;
  return <Modal isOpen stickyHeader onClose={onClose} title={title} icon={<Icon size={20}/>}
    maxWidth="4xl" className="placement-dialog ad-records" bodyClassName="p-4 sm:p-5"
    footer={<div className="ad-records-footer">
      <span><Clock3 size={15}/>Giờ Việt Nam (GMT+7)</span>
      <OversightPager page={page} total={total} size={recordsPerPage} showRange={false} onChange={onPage}/>
    </div>}>
    {loading || failed || !rows.length ?
      <div className="ad-records-empty" role={failed ? 'alert' : 'status'}>
        <Icon size={30}/>
        {loading ? 'Đang tải…' : failed ? <>Không tải được dữ liệu.<button onClick={retry}>Thử lại</button></> :
          schedule ? <><strong>Chưa có lịch hiển thị</strong>Quảng bá đang chạy và sắp chạy sẽ xuất hiện tại đây.</> :
            <strong>Chưa có quyết định xét duyệt</strong>}
      </div> :
      rows.map(row => <article className="lock-product" key={row.id}>
        <header>
          <span className="lock-thumbnail"><Megaphone size={22}/></span>
          <div><h4>{row.title || 'Quảng bá không còn khả dụng'}</h4>
            {row.store && <p><Store size={14}/>{row.store}</p>}
          </div>
          <span className="ad-record-state" data-rejected={row.rejected}>{row.status}</span>
        </header>
        <dl>
          <div><dt>{schedule ? 'Bắt đầu' : 'Người thực hiện'}</dt>
            <dd>{schedule ? localTime.format(new Date(row.start)) : row.actor}</dd></div>
          <div><dt>{schedule ? 'Kết thúc' : 'Thời gian xét duyệt'}</dt>
            <dd>{localTime.format(new Date(row.end ?? row.start))}</dd></div>
        </dl>
      </article>)}
  </Modal>;
}
