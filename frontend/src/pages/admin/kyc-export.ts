import { Workbook } from 'exceljs';
import type { KycReviewEvent } from '../../services/kyc.service';

interface Partner {
  id: string;
  fullName: string;
  channelName: string;
  channelPlatform: string;
  followerCount: number;
  tierName: string;
  submitted?: string;
  reviewedAt?: string;
}

type Report =
  | { type: 'history'; rows: KycReviewEvent[]; labels: Record<KycReviewEvent['status'], string> }
  | { type: 'verified'; rows: Partner[] };

const clock = new Intl.DateTimeFormat('vi-VN', {
  timeZone: 'Asia/Ho_Chi_Minh', dateStyle: 'short', timeStyle: 'medium',
});

function times(start?: string, end?: string) {
  const a = Date.parse(start ?? '');
  const b = Date.parse(end ?? '');
  return [
    Number.isFinite(a) ? clock.format(a) : '',
    Number.isFinite(b) ? clock.format(b) : '',
    b >= a ? Math.round((b - a) / 1000) : null,
  ];
}

export function buildKycReport(report: Report) {
  const book = new Workbook();
  const history = report.type === 'history';
  const sheet = book.addWorksheet(history ? 'Lịch sử thẩm định' : 'Đối tác đã xác minh');
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
  const dates = ['Ngày nộp (VN)', 'Ngày xét duyệt (VN)', 'Thời gian xử lý (giây)'];
  const header = sheet.addRow(['Mã hồ sơ', 'Đối tác', ...dates, ...(history
    ? ['Người xét duyệt', 'Kết quả', 'Lý do / Ghi chú', 'Mã lượt thẩm định']
    : ['Nền tảng', 'Tên kênh', 'Người theo dõi', 'Hạng hiện tại'])]);
  header.font = { bold: true, color: { argb: 'FF231D15' } };
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEEDFC6' } };
  header.height = 25;
  sheet.autoFilter = 'A1:I1';
  [40, 28, 25, 25, 25, 26, 25, history ? 54 : 20, history ? 40 : 18].forEach((width, i) => {
    sheet.getColumn(i + 1).width = width;
  });
  if (report.type === 'history') {
    sheet.getColumn(8).alignment = { wrapText: true };
    for (const e of report.rows) {
      sheet.addRow([e.profileId ?? '', e.applicantName, ...times(e.submittedAt, e.reviewedAt),
        e.reviewerName ?? '', report.labels[e.status], e.note ?? '', e.id]);
    }
  } else {
    for (const p of report.rows) {
      sheet.addRow([p.id, p.fullName, ...times(p.submitted, p.reviewedAt),
        p.channelPlatform, p.channelName, p.followerCount, p.tierName]);
    }
  }
  return book;
}

export async function exportKyc(report: Report) {
  const buffer = await buildKycReport(report).xlsx.writeBuffer();
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  }));
  const name = report.type === 'history' ? 'lich-su-tham-dinh' : 'doi-tac-da-xac-minh';
  link.download = name + '-' + new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }) + '.xlsx';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
