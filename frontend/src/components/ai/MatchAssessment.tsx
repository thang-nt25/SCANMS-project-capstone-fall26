import { Video, MousePointerClick, PackageCheck, ArrowRight, CircleCheck, TriangleAlert, Layers, Handshake, Target } from 'lucide-react';
import type { KolMatchResult, TargetProductSummary } from '../../services/ai-recommendation.service';
import { activePerformanceAxes } from './matching-settings';

const fmt = (n: number) => n.toLocaleString('vi-VN',{maximumFractionDigits:2});

export function MatchAssessment({kol,product,cold,details=false}:{
  kol: KolMatchResult; product?: TargetProductSummary | null; cold: boolean; details?: boolean;
}) {
  const e = kol.evidence;
  const stats = kol.lifetimeStats;
  const positives: string[] = [];
  const checks: string[] = [];
  const category = product?.category || kol.matchedCategory;
  const followers = e?.followers ?? kol.socialChannels.reduce((sum,ch)=>sum + Math.max(0,ch.followerCount),0);
  const avg = stats.avgSellingPrice ?? 0;
  if (category && e?.specialtyMatch === 'EXACT') positives.push('Ngành đăng ký trùng với ngành '+category+' của sản phẩm.');
  else if (category && e?.specialtyMatch === 'RELATED') positives.push('Chuyên môn khai báo thuộc cùng nhóm với '+category+'.');
  else if (category && e?.specialtyMatch === 'PROFILE') positives.push('Từ khóa hồ sơ khớp ngành '+category+'.');
  else if (category) checks.push('Chưa có chuyên môn khai báo khớp với '+category+'. Cần đối chiếu bài đăng thực tế.');
  if (e?.semanticSimilarity != null) {
    const scopeText = stats.totalOrders > 0 ? 'hồ sơ và sản phẩm từng bán' : 'nội dung hồ sơ với sản phẩm';
    const text = 'Độ tương đồng '+scopeText+' đạt '+fmt(e.semanticSimilarity)+'/100.';
    if (e.semanticSimilarity >= 65) positives.push(text);
    else checks.push(text);
  } else if (e?.semanticSource === 'PROFILE_LEXICAL_FALLBACK') checks.push('Chỉ đối chiếu được từ khóa. Chưa đo được độ tương đồng nội dung.');
  if (followers > 0) {
    const reach = fmt(followers)+' lượt theo dõi khai báo'+(kol.socialChannels.length?' trên '+kol.socialChannels.length+' kênh (thông tin lọc phụ trợ).':'.');
    positives.push(reach);
  }
  else checks.push('Chưa có số người theo dõi khai báo.');
  if (cold) {
    checks.push('Có '+stats.totalOrders+' đơn hợp lệ trong 365 ngày.');
  } else {
    if (e?.industryShare != null && category) {
      (e.industryShare >= 50 ? positives : checks).push(fmt(e.industryShare)+'% doanh thu cùng ngành (đã điều chỉnh theo thời gian).');
    }
    if (product?.price && avg) {
      const difference = 100 * (avg / product.price - 1);
      (Math.abs(difference)<=20 ? positives : checks).push('Giá bán trung bình '+
        (Math.abs(difference)<1 ? 'gần bằng giá đang chọn.' : (difference>0?'cao hơn ':'thấp hơn ')+fmt(Math.abs(difference))+'% so với sản phẩm này.'));
    } else checks.push('Chưa đủ dữ liệu để đối chiếu mức giá.');
    if (stats.totalClicks) {
      (kol.scoreBreakdown.conversionRateScore>=60 ? positives : checks).push(
        'Tỷ lệ chuyển đổi '+fmt(stats.conversionRate)+'% (điểm '+fmt(kol.scoreBreakdown.conversionRateScore)+'/100).');
    } else checks.push('Thiếu lượt nhấp để kiểm chứng tỷ lệ chuyển đổi.');
  }
  if (e?.sampleCount && e.sampleOnTime != null) {
    (e.sampleOnTime===e.sampleCount ? positives : checks).push(e.sampleOnTime+'/'+e.sampleCount+' lần nộp video mẫu đúng hạn.');
  }
  if (e?.refundedOrders) checks.push(e.refundedOrders+'/'+e.deliveredOrders+' đơn có ghi nhận hoàn hoặc trả hàng.');
  if (e?.fraudPenalty) checks.push('Có tín hiệu rủi ro lượt truy cập cần xác minh trước khi hợp tác.');
  if (!e?.sampleCount && !e?.deliveredOrders) checks.push('Chưa có lịch sử giao hàng hoặc mẫu.');
  const focus = product?.title || category || 'sản phẩm này';
  const terms = e?.contentMatches?.join(', ');
  if (e?.contentSimilarity != null) {
    (e.contentSimilarity >= 65 ? positives : checks).push(
      'Tiêu đề và chú thích video đạt '+fmt(e.contentSimilarity)+'/100 khi so với '+focus+'.'+
      (terms ? ' Từ khóa trùng tên sản phẩm gồm '+terms+'.' : ' Chưa thấy từ khóa đặc trưng trùng tên sản phẩm.'));
  } else checks.push(e?.contentCount ? 'Chưa tính được điểm video.'+(terms ? ' Từ khóa trùng gồm '+terms+'.' : '') : 'Chưa có tiêu đề hoặc chú thích video mẫu đã nghiệm thu để đối chiếu. Không trừ điểm vì thiếu video.');
  const trial = cold || !stats.totalClicks || !avg || !product?.price || avg < product.price*0.8 || (kol.scoreBreakdown.conversionRateScore ?? 0)<60;
  if (details) {
    const risk = !!e?.fraudPenalty;
    const review = (kol.scoreBreakdown.categoryScore ?? 0)<55 || (e?.contentSimilarity != null && e.contentSimilarity<50);
    const pilot = trial || e?.contentSimilarity == null;
    const priceGap = !cold && product?.price && avg ? Math.round((product.price/avg-1)*100) : null;
    const plan = risk ? ['Xác minh lượt nhấp','Kiểm tra nguồn truy cập','Chỉ mời khi đã xác minh']
      : review ? ['Xin kịch bản mẫu','Kiểm tra đúng chủ đề','Duyệt trước khi gửi mẫu']
      : [pilot ? 'Thử 1 video trải nghiệm' : 'Đăng video giới thiệu','Gắn liên kết riêng',cold ? 'Ghi nhận đơn đầu tiên' : 'So với tỷ lệ chuyển đổi cũ'];
    const facts = cold ? [
      ['Chuyên môn',e?.specialtyMatch==='EXACT'?'Trùng ngành':e?.specialtyMatch==='RELATED'?'Cùng nhóm':e?.specialtyMatch==='PROFILE'?'Khớp từ khóa':'Cần xác minh'],
      ['Người theo dõi',followers ? fmt(followers) : 'Chưa rõ'],
      ['Video đối chiếu',fmt(e?.contentCount ?? 0)]
    ] : [
      ['Đơn hợp lệ',fmt(stats.totalOrders)],['Chuyển đổi',stats.totalClicks ? fmt(stats.conversionRate)+'%' : 'Chưa rõ'],
      ['Doanh thu cùng ngành',e?.industryShare == null ? 'Chưa rõ' : fmt(e.industryShare)+'%']
    ];
    return <section className="grid gap-3 text-sm text-[#1A1612]">
      <div className="flex items-center gap-3 border-l-4 border-[#C59B58] bg-[#FBF5EB] px-4 py-3">
        <Target size={26} className="shrink-0 text-[#986A26]"/>
        <div><span className="text-xs text-[#695A43]">Đề xuất hợp tác · {focus}</span>
          <h5 className="text-lg">{risk?'Tạm hoãn để xác minh':review?'Kiểm tra nội dung trước khi mời':pilot?'Nên thử ở quy mô nhỏ':'Ưu tiên chiến dịch bán hàng'}</h5></div>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-[#EAE4D7] border border-[#EAE4D7] py-3 text-center">
        {facts.map(([label,val])=><div className="grid content-between gap-1 px-1" key={label}><dt className="text-xs text-[#695A43]">{label}</dt><dd className="text-sm font-bold tabular-nums sm:text-xl">{val}</dd></div>)}
      </dl>
      <ol className="grid gap-2 sm:grid-cols-3">
        {plan.map((text,i)=>{
          const Icon = [Video,MousePointerClick,PackageCheck][i];
          return <li key={text} className="relative flex items-center gap-2 bg-[#FAF8F5] p-3 sm:flex-col sm:text-center">
            <Icon size={21} className="shrink-0 text-[#96682A]"/><b>{i+1}. {text}</b>
            {i<2 && <ArrowRight size={17} className="absolute -right-3 top-1/2 z-10 hidden -translate-y-1/2 text-[#996728] sm:block"/>}
          </li>;
        })}
      </ol>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="border border-[#EAE4D7] p-3">
          <h5 className="mb-2 flex items-center gap-2"><Layers size={17}/> {priceGap==null?'Chủ đề cần thử':'Giá bán'}</h5>
          {priceGap!=null && product?.price ? <>
            {([['Sản phẩm',product.price],['CTV bán TB',avg]] as const).map(([label,n])=><div key={label} className="mb-1 grid grid-cols-[6rem_1fr_auto] items-center gap-2 text-xs">
              {label}<div className="h-2 bg-[#F3EFE6]"><div className="h-full bg-[#C59B58]" style={{width:(100*n/Math.max(avg,product.price))+'%'}}/></div><b>{fmt(n)} ₫</b>
            </div>)}
            <small>{priceGap===0?'Gần mức giá thường bán':(priceGap<0?'Thấp hơn ':'Cao hơn ')+Math.abs(priceGap)+'% so với giá trung bình'}</small>
          </> : <span>{terms || category || focus} · Xin một ví dụ sử dụng sản phẩm.</span>}
        </div>
        <div className="border border-[#EAE4D7] p-3">
          <h5 className="mb-2 flex items-center gap-2"><TriangleAlert size={17} className="text-[#D97706]"/>Cần kiểm tra</h5>
          {risk?'Xác minh lượt nhấp bất thường trước khi gửi mẫu.':e?.contentSimilarity==null?'Chưa có điểm video. Xin một video cùng chủ đề trước khi tăng ngân sách.':'Nội dung video khớp '+fmt(e.contentSimilarity)+'/100. '+(terms?'Kiểm tra cách giới thiệu '+terms+'.':'Xem lại cách giới thiệu sản phẩm.')}
        </div>
      </div>
    </section>;
  }
  return <section className="match-assessment space-y-4">

    {!!kol.specialtyCategories?.length && <p>Chuyên môn đăng ký · {kol.specialtyCategories.join(' · ')}</p>}
    <div className="match-assessment-grid">
      <div><h5><CircleCheck size={18}/>Thế mạnh</h5><ul>{(positives.length ? positives : ['Chưa đủ bằng chứng để xác định thế mạnh.']).map(text=><li key={text}>{text}</li>)}</ul></div>
      <div><h5><TriangleAlert size={18}/>Điểm cần kiểm tra</h5><ul>{(checks.length ? checks : ['Chưa ghi nhận điểm cần kiểm tra.']).map(text=><li key={text}>{text}</li>)}</ul></div>
    </div>


  </section>;
}

export function AssessmentGuide({kol,product}: {kol:KolMatchResult; product?:TargetProductSummary|null}) {
  const e = kol.evidence;
  const avg = kol.lifetimeStats.avgSellingPrice;
  const cold = Boolean(kol.isRisingStar);
  const main = activePerformanceAxes.map(axis=>({...axis,weight:kol.scoringWeights?.[axis.axis] ?? 0}))
    .sort((a,b)=>b.weight-a.weight)[0];
  return <>
    <section><h4><Target size={18}/>Điểm phù hợp</h4>
      <p>Thang điểm 0–100 chấm chung 3 tiêu chí (Ngành &amp; nội dung, Hiệu suất bán, Khớp giá) cho mọi CTV. Điểm càng cao, CTV càng phù hợp với sản phẩm.</p>
      {cold && <p>Tiêu chí chưa phát sinh dữ liệu (0 đơn hàng) được ẩn thay vì chấm điểm giả; nếu có vi phạm hạn nộp mẫu, hoàn đơn hoặc lưu lượng bất thường sẽ hiện dòng cảnh báo riêng thay vì cộng/trừ điểm giả.</p>}
    </section>
    <section><h4><Layers size={18}/>Trọng số</h4>
      <p>Mỗi tiêu chí đóng góp theo trọng số được chọn.</p>
      {main.weight>0 ? <><p>{main.label}</p><b>{fmt(kol.scoreBreakdown[main.axis] ?? 0)} × {fmt(main.weight*100)}% ≈ {fmt((kol.scoreBreakdown[main.axis] ?? 0)*main.weight)} điểm</b></> : <b>Ví dụ · 80 × 30% = 24 điểm</b>}
    </section>
    <section><h4><Handshake size={18}/>Gợi ý hợp tác</h4>
    <p>{e?.fraudPenalty ? 'Xác minh nguồn lượt nhấp trước khi gửi đề nghị.' : cold ? 'Yêu cầu một ý tưởng nội dung hoặc gửi hàng mẫu hạn 14 ngày để tạo đơn đầu tiên.' : product?.price && avg && avg < product.price*0.8 ? 'Kiểm tra khả năng bán ở mức giá cao hơn qua một đợt thử trước khi cam kết doanh số.' : 'Xem nội dung gần nhất trong cùng ngành và thống nhất chỉ tiêu hợp tác minh bạch.'}</p>
      {e?.semanticSimilarity != null && e.semanticSimilarity < 65 && <p>Xem thêm bài đánh giá sản phẩm tương tự.</p>}
    </section>
  </>;
}
