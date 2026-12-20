import { MatchingHelp } from './MatchingHelp';
import { Calculator, SlidersHorizontal, Users } from 'lucide-react';
import type { MatchingWeights } from '../../services/ai-recommendation.service';
import { Modal } from '../ui/Modal';
import { matchingAxes, potentialAxes } from './matching-settings';
import { getReachSteps, type Bands } from './matching-simulation';
import { fmtScore, reachEquation } from './ScoreExplanation';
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

function GuideHelp({ cold, hint, bands }: Pick<GuideProps, 'cold' | 'hint' | 'bands'>) {
  return <MatchingHelp title="Hướng dẫn tính điểm">
        <strong>Nhóm KOL</strong>
        <p>{hint} Chỉ so sánh trong cùng nhóm. Điểm phù hợp không phải xác suất bán hàng.</p>
        <strong>Điểm phù hợp</strong>
        <p>(Tổng điểm theo trọng số + điểm so sánh trong nhóm) ÷ 2. Độ tin cậy chỉ được tính theo trọng số đã chọn.</p>
        <p>Hệ thống làm tròn ở bước cuối. Ví dụ, từ 20,5 đến dưới 21,5 được 21 điểm.</p>
        <strong>Điểm theo dõi</strong>
        <p>Cộng lượt theo dõi đã khai báo sau khi loại kênh trùng. Một người theo dõi nhiều kênh có thể được tính nhiều lần.</p>
        <p>Điểm đầu khoảng + số lượt vượt mốc trước ÷ số lượt cần cho 1 điểm. Giữ phần lẻ khi tính và hiển thị tối đa 2 chữ số thập phân.</p>
        <p>{reachEquation(3200,bands)}<br/>{reachEquation(83000,bands)}</p>
        <p>{cold ? 'Điểm ảnh hưởng bằng điểm theo dõi.' : 'Điểm ảnh hưởng = 60% điểm theo dõi + 40% điểm hạng.'} Chọn “Giải thích điểm” trên thẻ KOL để thử số lượt khác.</p>
        <strong>Đối chiếu hồ sơ và video</strong>
        <p>Tiêu đề và chú thích video mẫu đã nghiệm thu chiếm 30% khi có một nội dung, 40% khi có hai và 50% từ ba nội dung trở lên trong phần hồ sơ. Khi chưa đo được độ tương đồng video, toàn bộ phần này dựa vào hồ sơ. Hệ thống chưa đo lượt tương tác, hình ảnh hay âm thanh trong video.</p>
        <p>Khi có dữ liệu ngành, điểm hồ sơ gồm 60% mức khớp ngành và 40% tương đồng nội dung. Nếu mô hình chưa sẵn sàng, hệ thống dùng từ khóa.</p>
        {!cold && <p>Doanh thu cùng ngành chiếm tối đa 30% điểm ngành và nội dung. Trọng số doanh thu giảm một nửa sau mỗi 45 ngày. Điểm chuyển đổi được điều chỉnh theo lượt nhấp. Giá bán trung bình càng gần giá sản phẩm, điểm khớp giá càng cao.</p>}
        <p>Phương pháp TOPSIS so sánh các KOL đủ điều kiện trong nhóm trước khi lọc hiển thị, với hai mốc tham chiếu 0 và 100.</p>
  </MatchingHelp>;
}

export function ScoreGuide({cold,group,goal,hint,weights,scanned,bands,onClose}: GuideProps) {
  const steps = getReachSteps(bands);
  const axes: ReadonlyArray<typeof matchingAxes[number]> = cold ? potentialAxes : matchingAxes;
  return <Modal isOpen onClose={onClose} title="Cách tính điểm phù hợp" stickyHeader
    icon={<Calculator size={19}/>} maxWidth="4xl" className="radar-score-info"
    belowHeader={<GuideHelp cold={cold} hint={hint} bands={bands}/>}>
    <div className="sg-context">
      <strong>{group}</strong><span>{goal}</span>
      {scanned > 0 && <small>Đã quét {fmtScore(scanned)} hồ sơ</small>}
    </div>
    <div className="sg-columns">
      <section>
        <h4><SlidersHorizontal size={17}/>Trọng số tiêu chí</h4>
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
        <h4><Users size={18}/>Điểm người theo dõi</h4>
        <div className="sg-table"><table aria-label="Quy đổi lượt theo dõi">
          <thead><tr><th>Lượt theo dõi</th><th>Lượt / +1 điểm</th><th>Điểm</th></tr></thead>
          <tbody>{steps.map(({start,end,step,points,max})=><tr key={end}>
            <td>{fmtScore(start ? start+1 : 0)}–{fmtScore(end)}</td>
            <td>{fmtScore(step,6)}</td><td>{fmtScore(points)}–{fmtScore(max)}</td>
          </tr>)}
          <tr><td>Trên {fmtScore(steps[steps.length-1].end)}</td><td>—</td><td>100</td></tr></tbody>
        </table></div>
      </section>
    </div>
  </Modal>;
}
