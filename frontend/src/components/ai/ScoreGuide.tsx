import { MatchingHelp } from './MatchingHelp';
import { Calculator, SlidersHorizontal, Filter } from 'lucide-react';
import type { MatchingWeights } from '../../services/ai-recommendation.service';
import { Modal } from '../ui/Modal';
import { activePerformanceAxes, potentialAxes } from './matching-settings';
import type { Bands } from './matching-simulation';
import { fmtScore } from './ScoreExplanation';
import './score-guide.css';

type GuideProps = {
  cold: boolean;
  group: string;
  goal: string;
  hint: string;
  weights: MatchingWeights;
  scanned: number;
  bands?: Bands;
  onClose: () => void;
};

function GuideHelp({ cold, hint }: Pick<GuideProps, 'cold' | 'hint'>) {
  return <MatchingHelp title="Hướng dẫn tính điểm">
        <strong>Nhóm CTV</strong>
        <p>{hint} Chỉ so sánh trong cùng nhóm. Điểm phù hợp không phải xác suất bán hàng.</p>
        <strong>Điểm phù hợp (TOPSIS thuần)</strong>
        <p>Xếp hạng bằng khoảng cách tới phương án lý tưởng (Hwang &amp; Yoon, 1981) với hai mốc neo 0 và 100. Đóng góp tuyến tính chỉ dùng để tham khảo.</p>
        <strong>Follower &amp; Hạng nội bộ</strong>
        <p>Không tính vào điểm phù hợp. Shop Manager chủ động lọc theo <strong>Cấp bậc (Đồng–Kim Cương)</strong>, <strong>Tầng follower (Nano–Mega)</strong> và <strong>Nền tảng MXH</strong> trong Bộ lọc phụ trợ.</p>
        <strong>Đối chiếu hồ sơ &amp; nội dung</strong>
        <p>Kết hợp tìm kiếm từ khóa <strong>BM25</strong> và ngữ nghĩa <strong>SBERT</strong> qua <strong>RRF</strong>, cộng video mẫu đã nghiệm thu (tối đa 50% phần hồ sơ).</p>
        {!cold && <p>Với CTV cũ, doanh thu sạch cùng ngành chiếm tối đa 65% trục Ngành &amp; nội dung. Chuyển đổi dùng cận dưới <strong>Beta-Binomial 95%</strong> (không phạt kép).</p>}
        <strong>Độ tin cậy</strong>
        <p>{cold ? 'Khởi điểm trung tính 78/100 (chưa có đơn ≠ uy tín tuyệt đối), cộng/trừ Rubric eKYC 4 tiêu chí và vi phạm.' : 'Tính từ tỷ lệ đơn sạch (Beta-smoothed), SLA hàng mẫu 14 ngày, tín hiệu fraud, Rubric eKYC và cờ vi phạm Deal/mẫu.'}</p>
  </MatchingHelp>;
}

export function ScoreGuide({cold,group,goal,hint,weights,scanned,onClose}: GuideProps) {
  const axes = cold ? potentialAxes : activePerformanceAxes;
  return <Modal isOpen onClose={onClose} title="Cách tính điểm phù hợp" stickyHeader
    icon={<Calculator size={19}/>} maxWidth="4xl" className="radar-score-info"
    belowHeader={<GuideHelp cold={cold} hint={hint}/>}>
    <div className="sg-context">
      <strong>{group}</strong><span>{goal}</span>
      {scanned > 0 && <small>Đã quét {fmtScore(scanned)} hồ sơ</small>}
    </div>
    <div className="sg-columns">
      <section>
        <h4><SlidersHorizontal size={17}/>Trọng số tiêu chí ({cold ? '2 trục' : '4 trục'})</h4>
        <dl>{axes.map(({key,label}) => <div key={key}>
          <dt>{label}</dt><dd><span><i style={{width:weights[key]+'%'}}/></span>{weights[key]}%</dd>
        </div>)}</dl>
        <div className="sg-sum">Tổng trọng số <strong>{axes.reduce((sum,a)=>sum+weights[a.key],0)}%</strong></div>
        <h4>Thang điểm phù hợp</h4>
        <div className="sg-levels">{(cold ? [['0–64','Cần kiểm chứng'],['65–77','Có tiềm năng'],['78–100','Tiềm năng cao']] :
          [['0–64','Cần cân nhắc'],['65–77','Phù hợp'],['78–100','Rất phù hợp']]).map(([range,label]) =>
            <div key={range}><strong>{range}</strong>{label}</div>)}</div>
      </section>
      <section>
        <h4><Filter size={18}/>Bộ lọc phụ trợ (không cộng điểm)</h4>
        <div className="space-y-2 text-xs leading-relaxed text-[#594F41] rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] p-3">
          <p><strong>Cấp bậc nội bộ:</strong> Đồng, Bạc, Vàng, Kim Cương.</p>
          <p><strong>Tầng follower:</strong> Nano (&lt;10k), Micro (10k–100k), Mid (100k–500k), Macro (500k–1M), Mega (≥1M).</p>
          <p><strong>Nền tảng MXH:</strong> TikTok, YouTube, Facebook, Instagram, Telegram...</p>
          <p className="text-[#7D715E]">Tách khỏi điểm số để tránh thiên vị/hardcode follower tự khai và giúp Shop chọn đúng tệp theo ngân sách.</p>
        </div>
      </section>
    </div>
  </Modal>;
}
