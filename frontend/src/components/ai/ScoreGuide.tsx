import { Calculator, SlidersHorizontal, Filter } from 'lucide-react';
import type { MatchingWeights } from '../../services/ai-recommendation.service';
import { Modal } from '../ui/Modal';
import { activePerformanceAxes } from './matching-settings';
import { fmtScore, type Bands } from './ScoreExplanation';
import './score-guide.css';

type GuideProps = {
  cold?: boolean;
  group: string;
  goal: string;
  hint: string;
  weights: MatchingWeights;
  scanned: number;
  bands?: Bands;
  onClose: () => void;
};

export function ScoreGuide({group,goal,hint,weights,scanned,onClose}: GuideProps) {
  const axes = activePerformanceAxes;
  return <Modal isOpen onClose={onClose} title="Cách tính điểm phù hợp" stickyHeader
    icon={<Calculator size={19}/>} maxWidth="4xl" className="radar-score-info">
    <div className="sg-context">
      <strong>{group}</strong><span>{goal}</span>
      {scanned > 0 && <small>Đã quét {fmtScore(scanned)} hồ sơ</small>}
    </div>
    <p className="mb-3 text-xs leading-relaxed text-[#594F41]">{hint}</p>
    <div className="sg-columns">
      <section>
        <h4><SlidersHorizontal size={17}/>Trọng số tiêu chí (3 trục thống nhất)</h4>
        <dl>{axes.map(({key,label}) => <div key={key}>
          <dt>{label}</dt><dd><span><i style={{width:weights[key]+'%'}}/></span>{weights[key]}%</dd>
        </div>)}</dl>
        <div className="sg-sum">Tổng trọng số <strong>{axes.reduce((sum,a)=>sum+weights[a.key],0)}%</strong></div>
        <h4>Phân loại theo phân vị nhóm</h4>
        <div className="sg-levels">{[
          ['25% đầu','Rất phù hợp'],
          ['25–55%','Phù hợp'],
          ['Còn lại','Cần cân nhắc'],
        ].map(([range,label]) =>
            <div key={range}><strong>{range}</strong>{label}</div>)}</div>
        <div className="space-y-2 text-xs leading-relaxed text-[#594F41] rounded-[6px] border border-[#EAE4D7] bg-[#FAF8F5] p-3 mt-3">
          <p><strong>Chế độ CTV tiềm năng:</strong> Chấm 100% theo Ngành &amp; nội dung; các tiêu chí chưa phát sinh dữ liệu (0 đơn hàng) được ẩn khỏi thẻ thay vì chấm điểm nền giả. Nếu có trễ mẫu hạn 14 ngày, hoàn trả, chưa đạt chỉ tiêu thỏa thuận hoặc lưu lượng bất thường, hệ thống hiện dòng cảnh báo trực tiếp trên thẻ CTV.</p>
        </div>
      </section>
      <section>
        <h4><Filter size={18}/>Bộ lọc phụ trợ (không cộng điểm)</h4>
        <div className="space-y-2 text-xs leading-relaxed text-[#594F41] rounded-[6px] border border-[#EAE4D7] bg-[#FAF8F5] p-3">
          <p><strong>Cấp bậc nội bộ:</strong> Đồng, Bạc, Vàng, Kim Cương.</p>
          <p><strong>Số người theo dõi:</strong> Chọn khoảng phù hợp với quy mô kênh bạn cần.</p>
          <p><strong>Nền tảng mạng xã hội:</strong> TikTok, YouTube, Facebook, Instagram, Telegram...</p>
          <p className="text-[#7D715E]">Tách khỏi điểm số để tránh thiên vị số lượng tự khai và giúp cửa hàng chọn đúng tệp theo ngân sách.</p>
        </div>
      </section>
    </div>
  </Modal>;
}
