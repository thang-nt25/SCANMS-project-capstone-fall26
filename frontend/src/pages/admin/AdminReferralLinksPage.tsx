import { BarChart3, Download } from 'lucide-react';
import { downloadReport } from '@/utils/report-export';
import { publicWebsiteUrl } from '@/utils/public-url';
import { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  Link2,
  ShieldAlert,
  Search,
  User,
  Store,
  AlertCircle,
  Info,
  Loader2,
  CheckCircle2,
  Copy,
  ExternalLink,
  TrendingUp,
  ShoppingBag,
  Clock3,
  LockKeyhole,
  UnlockKeyhole,
  MousePointerClick,
  Music2, Globe, Users, PlaySquare, Camera,
} from 'lucide-react';
import { referralLinksService } from '../../services/referral-links.service';
import type { ReferralLinkItem, LinkReportRow } from '../../services/referral-links.service';
import { toast } from '../../utils/toast';
import { FilterMenu } from '@/components/common/FilterMenu';
import { FinancePeriod, periodRange, type Period } from '@/components/wallet/FinancePeriod';
import { OversightMetrics, OversightPager } from './OversightLayout';
import { Modal } from '../../components/ui/Modal';

const PAGE_SIZE = 10;

export default function AdminReferralLinksPage({actions}: {actions?: HTMLElement | null}) {
  const [period,setPeriod] = useState<Period>('all');
  const [reportOpen, setReportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [channels,setChannels] = useState<Map<string,ChannelStats> | null>(null);
  const [totals,setTotals] = useState<{clicks:number; orders:number}|null>(null);
  const sequence=useRef(0);
  const [links, setLinks] = useState<ReferralLinkItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);


  const [search, setSearch] = useState('');
  const [query,setQuery] = useState('');
  const [detailLink,setDetailLink] = useState<ReferralLinkItem|null>(null);
  const [statusFilter, setStatusFilter] = useState('');
  const [channelFilter, setChannelFilter] = useState('');
  const [page, setPage] = useState(1);

  const [totalLinks, setTotalLinks] = useState(0);



  const [isBlockModalOpen, setIsBlockModalOpen] = useState(false);
  const [unblockLink, setUnblockLink] = useState<ReferralLinkItem | null>(null);
  const [unblocking, setUnblocking] = useState(false);
  const [selectedLinkToBlock, setSelectedLinkToBlock] = useState<ReferralLinkItem | null>(null);
  const [blockReason, setBlockReason] = useState('');
  const [isSubmittingBlock, setIsSubmittingBlock] = useState(false);

  const filters = useCallback(() => ({
    ...periodRange(period), status: statusFilter || undefined,
    channel: channelFilter || undefined, search: query || undefined,
  }), [period,statusFilter,channelFilter,query]);

  const getPage = useCallback((page:number,limit:number) =>
    referralLinksService.getAdminReferralLinks({ page, limit, ...filters() }), [filters]);

  const reportCache = useRef<{ expires: number; rows: Promise<LinkReportRow[]> } | null>(null);
  const reportRows = useCallback(() => {
    if (links.length === totalLinks) return Promise.resolve<LinkReportRow[]>(links);
    const cached = reportCache.current;
    if (cached && cached.expires > Date.now()) return cached.rows;
    const request = sequence.current;
    async function collect() {
      const rows = new Map<string, LinkReportRow>();
      const params = filters();
      // Older servers without channel totals only support the paged list.
      const pages = Math.ceil(totalLinks / (channels ? 500 : 100));
      for (let start = 1; start <= pages; start += 3) {
        const batch = await Promise.all(Array.from(
          { length: Math.min(3, pages - start + 1) }, async (_, i) => channels
            ? referralLinksService.getAdminLinkReport({ ...params, page: start + i })
            : (await getPage(start + i, 100)).data
        ));
        if (request !== sequence.current) throw new Error('Bộ lọc đã thay đổi');
        for (const items of batch) for (const row of items) rows.set(row.id, row);
      }
      if (rows.size !== totalLinks) throw new Error('Số liên kết đã thay đổi');
      return Array.from(rows.values());
    }
    const rows = collect();
    reportCache.current = { expires: Date.now() + 15000, rows };
    rows.catch(() => {
      if (reportCache.current?.rows === rows) reportCache.current = null;
    });
    return rows;
  }, [links, totalLinks, channels, filters, getPage]);

  function prepareExport() {
    if (!loading && !errorMsg && totalLinks <= 500) void reportRows();
  }

  async function exportLinks() {
    setExporting(true);
    try {
      const all = await reportRows();
      if (!all.length) return toast.error('Không có liên kết phù hợp.');
      downloadReport('lien-ket-tiep-thi.csv', [
        ['Mã link','Liên kết','Ngày tạo','Sản phẩm','Cửa hàng','KOL','Kênh','Lượt nhấp','Đơn','Trạng thái'],
        ...all.map(row => [row.shortCode,row.shortUrl,new Date(row.createdAt).toLocaleDateString('vi-VN'),
          row.product?.title,row.store?.name,row.collaborator?.fullName,row.channel || 'Chưa gắn',row.totalClicks,row.totalOrders,row.status]),
      ]);
    } catch {
      toast.error('Không thể tổng hợp đầy đủ liên kết. Vui lòng thử lại.');
    } finally { setExporting(false); }
  }

  const fetchAdminLinks = useCallback(async () => {
    const request = ++sequence.current;
    reportCache.current = null;
    setLoading(true);
    setChannels(null);
    setReportOpen(false);
    setErrorMsg(null);
    try {
      const res = await getPage(page, PAGE_SIZE);
      if(request!==sequence.current) return;
      setTotals(res.meta.totalClicks == null || res.meta.totalOrders == null ? null :
        { clicks:res.meta.totalClicks, orders:res.meta.totalOrders });
      if (Array.isArray(res.meta.channels)) {
        const groups = new Map<string, ChannelStats>();
        for (const row of res.meta.channels) groups.set(row.channel || 'Chưa gắn', row);
        if (groups.size) setChannels(groups);
      }
      setLinks(res.data);
      setTotalLinks(res.meta.total);
      setPage(current=>Math.min(current,Math.max(1,Number(res.meta.totalPages)||1)));
    } catch (err: any) {
      if(request!==sequence.current) return;
      if (err?.response?.status === 403 || err?.status === 403) {
        setErrorMsg('Bạn không có quyền quản trị cấp sàn (SYSTEM_ADMIN hoặc SYSTEM_MANAGER) để truy cập dữ liệu liên kết tiếp thị này.');
      } else {
        setErrorMsg(err.message || 'Lỗi khi tải danh sách liên kết tiếp thị toàn hệ thống');
      }
    } finally {
      if (request===sequence.current) setLoading(false);
    }
  }, [page, getPage]);

  useEffect(() => {
    fetchAdminLinks();
  }, [fetchAdminLinks]);

  // Older servers return totals without a channel breakdown. Fetch once per filter set.
  useEffect(() => {
    if (!reportOpen || channels || loading) return;
    let cancelled = false;
    async function loadChannels() {
      const rows = await reportRows();
      if (cancelled) return;
      const groups = new Map<string, ChannelStats>();
      for (const row of rows.values()) {
        const key = row.channel || 'Chưa gắn';
        const group = groups.get(key) ?? { count: 0, clicks: 0, orders: 0 };
        group.count++;
        group.clicks += Number(row.totalClicks);
        group.orders += Number(row.totalOrders);
        groups.set(key, group);
      }
      setChannels(groups);
    }
    loadChannels().catch(() => {
      if (cancelled) return;
      setReportOpen(false);
      toast.error('Không thể tổng hợp đầy đủ liên kết. Vui lòng thử lại.');
    });
    return () => { cancelled = true; };
  }, [reportOpen, channels, loading, reportRows]);

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    setPage(1);
    setQuery(search.trim());
  };


  const handleOpenBlockModal = (link: ReferralLinkItem) => {
    setSelectedLinkToBlock(link);
    setBlockReason('');
    setIsBlockModalOpen(true);
  };


  const handleConfirmBlock = async () => {
    if (!selectedLinkToBlock || isSubmittingBlock || blockReason.trim().length < 5 || blockReason.trim().length > 255) return;
    setIsSubmittingBlock(true);
    try {
      await referralLinksService.blockLinkByAdmin(selectedLinkToBlock.id, blockReason.trim());
      setIsBlockModalOpen(false);
      setSelectedLinkToBlock(null);
      setBlockReason('');
      toast.success('Đã khóa liên kết tiếp thị vi phạm thành công');
      fetchAdminLinks();
    } catch (err: any) {
      toast.error(err.message || 'Không thể khóa liên kết tiếp thị này');
    } finally {
      setIsSubmittingBlock(false);
    }
  };

  const handleUnblock = async () => {
    if (!unblockLink || unblocking) return;
    setUnblocking(true);
    try {
      await referralLinksService.unblockLinkByAdmin(unblockLink.id);
      setUnblockLink(null);
      toast.success('Đã mở khóa liên kết tiếp thị');
      void fetchAdminLinks();
    } catch (err: any) {
      toast.error(err.message || 'Không thể mở khóa liên kết tiếp thị');
    } finally { setUnblocking(false); }
  };

  const handleCopy = async (shortCode: string, url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedCode(shortCode);
      toast.success('Đã sao chép liên kết');
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      toast.error('Không thể sao chép liên kết. Vui lòng thử lại.');
    }
  };

  useEffect(() => {
    if (!isBlockModalOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !isSubmittingBlock) setIsBlockModalOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isBlockModalOpen, isSubmittingBlock]);

  return (
    <div id="admin-referral-links" className="grid gap-3 min-w-0 text-[#1A1612]">
      {actions && createPortal(<>
        <button type="button" disabled={loading || !!errorMsg} aria-busy={false} onClick={() => {
          if (!totalLinks) return toast.error('Không có liên kết phù hợp.');
          setReportOpen(true);
        }}>
          <BarChart3/>Hiệu suất kênh
        </button>
        <button type="button" disabled={exporting || loading || !!errorMsg} aria-busy={exporting} onPointerEnter={prepareExport} onFocus={prepareExport} onClick={() => void exportLinks()}>
          <Download/>{exporting ? 'Đang xuất…' : 'Xuất danh sách'}
        </button>
      </>,actions)}
      {actions && reportOpen && !channels && (
        <Modal isOpen title="Hiệu suất kênh" icon={<BarChart3 size={20}/>} maxWidth="4xl" stickyHeader
          className="channel-dialog" onClose={() => setReportOpen(false)}>
          <div role="status" className="flex items-center justify-center gap-2 p-8">
            <Loader2 size={18} className="animate-spin"/> Đang tổng hợp theo kênh…
          </div>
        </Modal>
      )}
      {actions && reportOpen && channels && <ChannelReport channels={channels} close={() => setReportOpen(false)} />}
      <OversightMetrics busy={loading || !!errorMsg} items={[
        ['Tổng liên kết',totalLinks.toLocaleString('vi-VN'),Link2,'Theo ngày tạo liên kết'],
        ['Lượt nhấp',totals?.clicks.toLocaleString('vi-VN') ?? '—',MousePointerClick,'Trên các liên kết đã lọc'],
        ['Đơn chuyển đổi',totals?.orders.toLocaleString('vi-VN') ?? '—',ShoppingBag,'Không tính đơn đã hủy'],
        ['Tỷ lệ chuyển đổi',totals?.clicks ? (totals.orders/totals.clicks).toLocaleString('vi-VN',{style:'percent',maximumFractionDigits:2}) : '—',TrendingUp,'Số đơn trên lượt nhấp'],
      ]}/>
      <div className="ops-panel">
      <div className="ops-tools">
        <h2>Danh sách liên kết</h2>
        <form onSubmit={handleSearch} className="flex gap-2 min-w-0">
          <div className="relative min-w-0 flex-1">
            <Search size={15} aria-hidden="true" className="absolute left-3 top-3 text-[#7D715E] pointer-events-none" />
            <input id="admin-referral-search" aria-label="Tìm liên kết tiếp thị" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm mã link, sản phẩm, KOL…" className="w-full h-[38px] pl-8.5 pr-2.5 py-2 border border-[#EAE4D7] rounded-lg bg-white text-[#1A1612] text-xs outline-none focus:border-[#C59B58] focus:ring-2 focus:ring-[#FBF5EB]" />
          </div>
        </form>
        <FinancePeriod compactBelow value={period} onChange={value => {setPeriod(value);setPage(1)}} hint="Theo ngày tạo liên kết"/>
        <FilterMenu label="Trạng thái liên kết" value={statusFilter} onChange={v=>{setStatusFilter(v);setPage(1)}}
          options={[['','Tất cả trạng thái'],['ACTIVE','Đang hoạt động'],['PAUSED','Tạm dừng'],['BLOCKED','Bị khóa'],['EXPIRED','Hết hạn']]}/>
        <FilterMenu label="Kênh tiếp thị" value={channelFilter} onChange={v=>{setChannelFilter(v);setPage(1)}}
          options={[['','Tất cả kênh'],['TIKTOK','TikTok'],['FACEBOOK','Facebook'],['YOUTUBE','YouTube'],['INSTAGRAM','Instagram'],['ZALO','Zalo'],['OTHER','Khác']]}/>
      </div>

      <section className="referral-list-section min-w-0 overflow-hidden bg-white" aria-label="Danh sách liên kết tiếp thị">
        {errorMsg ? (
          <div className="flex items-start gap-2.5 p-5 text-[#DC2626] text-xs leading-relaxed" role="alert"><AlertCircle size={18} className="shrink-0 mt-0.5" /><p>{errorMsg}</p></div>
        ) : loading ? (
          <div className="flex flex-col items-center justify-center gap-2.5 py-12 px-5 text-[#7D715E] text-center" role="status"><Loader2 size={24} className="animate-spin text-[#B88E4F]" /><p className="text-xs">Đang tải liên kết tiếp thị…</p></div>
        ) : links.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2.5 py-12 px-5 text-[#7D715E] text-center"><Link2 size={28} className="text-[#B88E4F]" /><h3 className="text-sm font-semibold text-[#1A1612]">Không tìm thấy liên kết</h3><p className="text-xs">Thử thay đổi từ khóa hoặc bộ lọc để xem kết quả.</p></div>
        ) : (
          <>
            <div className="referral-table-region" role="region" aria-label="Bảng liên kết tiếp thị">
              <table className="block w-full table-fixed border-collapse text-left lg:table [&_th]:px-3 [&_th]:text-xs [&_th]:font-medium [&_td]:min-w-0 [&_td]:p-3 [&_td]:align-middle [&_td]:text-xs">
                <caption className="sr-only">Liên kết tiếp thị trên hệ thống SCANMS</caption>
                <colgroup className="hidden lg:table-column-group"><col style={{width:'16%'}}/><col style={{width:'22%'}}/><col style={{width:'17%'}}/><col style={{width:'9%'}}/><col style={{width:'8%'}}/><col style={{width:'5%'}}/><col style={{width:'11%'}}/><col style={{width:'12%'}}/></colgroup>
                <thead className="hidden bg-[#FAF8F5] lg:table-header-group"><tr>
                  <th scope="col" className="h-11 px-3 py-2.5 border-b border-[#EAE4D7] text-[#7D715E] text-xs font-medium whitespace-nowrap">Mã link</th>
                  <th scope="col" className="h-11 px-3 py-2.5 border-b border-[#EAE4D7] text-[#7D715E] text-xs font-medium whitespace-nowrap">Sản phẩm & gian hàng</th>
                  <th scope="col" className="h-11 px-3 py-2.5 border-b border-[#EAE4D7] text-[#7D715E] text-xs font-medium whitespace-nowrap">KOL tiếp thị</th>
                  <th scope="col" className="h-11 px-3 py-2.5 border-b border-[#EAE4D7] text-[#7D715E] text-xs font-medium whitespace-nowrap">Kênh</th>
                  <th scope="col" className="h-11 px-3 py-2.5 border-b border-[#EAE4D7] text-[#7D715E] text-xs font-medium whitespace-nowrap text-right">Lượt nhấp</th>
                  <th scope="col" className="h-11 px-3 py-2.5 border-b border-[#EAE4D7] text-[#7D715E] text-xs font-medium whitespace-nowrap text-right">Đơn</th>
                  <th scope="col" className="h-11 px-3 py-2.5 border-b border-[#EAE4D7] text-[#7D715E] text-xs font-medium whitespace-nowrap">Trạng thái</th>
                  <th scope="col" className="h-11 px-3 py-2.5 border-b border-[#EAE4D7] text-[#7D715E] text-xs font-medium whitespace-nowrap text-center">Thao tác</th>
                </tr></thead>
                <tbody className="block lg:table-row-group">
                  {links.map((link) => {
                    const ChannelIcon=({TIKTOK:Music2,FACEBOOK:Users,YOUTUBE:PlaySquare,INSTAGRAM:Camera} as Record<string,typeof Music2>)[link.channel || ''] || Globe;
                    const fullUrl = publicWebsiteUrl('/r/' + link.shortCode);
                    const statusLabel = link.status === 'BLOCKED' ? 'Bị khóa' : link.status === 'PAUSED' ? 'Tạm dừng' : link.status === 'EXPIRED' ? 'Hết hạn' : 'Hoạt động';
                    return (
                      <tr key={link.id} className="grid min-h-[76px] grid-cols-2 items-center gap-y-1 border-b border-[#EAE4D7] transition-colors last:border-b-0 hover:bg-[#FAF8F5] lg:table-row">
                        <td data-label="Mã link" className="p-3 text-xs align-middle">
                          <div className="flex min-w-0 items-center gap-1">
                            <button type="button" className="min-w-0 flex-1 truncate text-left font-mono text-xs font-semibold text-[#805B27]" onClick={()=>setDetailLink(link)} title="Xem thông tin liên kết"><code className="whitespace-nowrap">{link.shortCode}</code></button>
                            <button type="button" onClick={() => { void handleCopy(link.shortCode, fullUrl); }} aria-label={'Sao chép liên kết ' + link.shortCode} title="Sao chép liên kết" className="grid place-items-center w-7 h-7 shrink-0 rounded text-[#7D715E] hover:text-[#B88E4F] hover:bg-[#FBF5EB] cursor-pointer">
                              {copiedCode === link.shortCode ? <CheckCircle2 size={14} className="text-[#059669]" /> : <Copy size={14} />}
                            </button>
                            <a href={fullUrl} target="_blank" rel="noreferrer" aria-label={'Mở liên kết ' + link.shortCode + ' trong tab mới'} title="Mở liên kết" className="grid place-items-center w-7 h-7 shrink-0 rounded text-[#7D715E] hover:text-[#B88E4F] hover:bg-[#FBF5EB] cursor-pointer"><ExternalLink size={13} /></a>
                          </div>
                          <p className="mt-0.5 truncate text-[#7D715E] text-[10px]">{new Date(link.createdAt).toLocaleDateString('vi-VN')}</p>
                        </td>
                        <td data-label="Sản phẩm & gian hàng" className="col-span-2 p-3 text-xs align-middle">
                          <div className="flex items-center gap-2.5 min-w-0">
                            {link.product?.imageUrl && <img src={link.product.imageUrl} alt={link.product.title} onError={(event) => { event.currentTarget.classList.add('hidden'); event.currentTarget.nextElementSibling?.classList.remove('hidden'); }} className="w-10 h-10 shrink-0 border border-[#EAE4D7] rounded-lg bg-white object-contain" />}
                            <span className={'grid place-items-center w-10 h-10 shrink-0 border border-[#EAE4D7] rounded-lg bg-white text-[#B88E4F] ' + (link.product?.imageUrl ? 'hidden' : '')}><ShoppingBag size={18} /></span>
                            <div className="min-w-0">
                              <p className="line-clamp-2 text-xs font-medium leading-relaxed" title={link.product?.title}>{link.product?.title || 'Sản phẩm không rõ'}</p>
                              <p className="flex items-center gap-1 mt-1 text-[#7D715E] text-[10px]"><Store size={11} className="text-[#B88E4F] shrink-0" /><span title={link.store?.name} className="truncate">{link.store?.name || 'Gian hàng'}</span></p>
                            </div>
                          </div>
                        </td>
                        <td data-label="KOL tiếp thị" className="p-3 text-xs align-middle">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="grid place-items-center w-8 h-8 shrink-0 border border-[#EEDFC6] rounded-full bg-white text-[#B88E4F] text-xs font-medium relative overflow-hidden">{link.collaborator?.avatarUrl && <img className="absolute inset-0 size-full object-cover" alt="" src={link.collaborator.avatarUrl} onError={e=>{e.currentTarget.hidden=true}}/>}{link.collaborator?.fullName?.charAt(0) || <User size={14} />}</span>
                            <div className="min-w-0"><p className="line-clamp-2 text-xs font-medium leading-relaxed" title={link.collaborator?.fullName}>{link.collaborator?.fullName || 'Ẩn danh'}</p><p className="truncate text-[#7D715E] text-[10px]" title={link.collaborator?.email}>{link.collaborator?.email || ''}</p></div>
                          </div>
                        </td>
                        <td data-label="Nguồn" className="p-3 text-xs align-middle">
                          <span className={`referral-source-label${link.channel ? '' : ' is-unspecified'}`} title={link.channel ? undefined : 'Liên kết chưa được gắn kênh chia sẻ'}><ChannelIcon size={14} className="inline mr-1 text-[#B88E4F]"/>{({ TIKTOK: 'TikTok', FACEBOOK: 'Facebook', YOUTUBE: 'YouTube', INSTAGRAM: 'Instagram', ZALO: 'Zalo', OTHER: 'Khác' } as Record<string, string>)[link.channel || ''] || link.channel || 'Chưa gắn kênh'}</span>
                          {link.utmSource && <p className="mt-0.5 truncate text-[#7D715E] text-[10px]" title={link.utmSource}>Nguồn: {link.utmSource}</p>}
                        </td>
                        <td data-label="Lượt nhấp" className="p-3 text-xs align-middle text-right tabular-nums">
                          <strong className="text-xs font-semibold">{(link.totalClicks || 0).toLocaleString('vi-VN')}</strong><p className="text-[10px] text-[#7D715E]">{(link.uniqueClicks || 0).toLocaleString('vi-VN')} duy nhất</p>
                        </td>
                        <td data-label="Đơn" className="p-3 text-xs align-middle text-right tabular-nums"><strong className="text-xs font-semibold">{(link.totalOrders || 0).toLocaleString('vi-VN')}</strong></td>
                        <td data-label="Trạng thái" className="p-3 text-xs align-middle">
                          <span className={'inline-flex items-center gap-1.5 text-xs leading-5 whitespace-nowrap ' + (link.status === 'BLOCKED' ? 'text-[#DC2626]' : 'text-[#655A49]')}>
                            {link.status === 'BLOCKED' ? <ShieldAlert size={12} className="text-[#DC2626] shrink-0" /> : link.status === 'PAUSED' ? <Clock3 size={12} className="text-[#B88E4F] shrink-0" /> : link.status !== 'EXPIRED' ? <CheckCircle2 size={12} className="text-[#059669] shrink-0" /> : null}
                            {statusLabel}
                          </span>
                          {link.status === 'BLOCKED' && link.disabledReason && <p className="line-clamp-2 mt-1 text-[#DC2626] text-[10px]" title={link.disabledReason}>{link.disabledReason}</p>}
                        </td>
                        <td data-label="Thao tác" className="p-3 text-center align-middle">
                          <button
                            type="button"
                            className="referral-lock-action"
                            data-unlock={link.status === 'BLOCKED'}
                            aria-label={`${link.status === 'BLOCKED' ? 'Mở khóa' : 'Khóa'} liên kết ${link.shortCode}`}
                            aria-haspopup="dialog"
                            onClick={() => link.status === 'BLOCKED' ? setUnblockLink(link) : handleOpenBlockModal(link)}
                          >
                            {link.status === 'BLOCKED'
                              ? <><UnlockKeyhole size={15} aria-hidden="true"/>Mở khóa</>
                              : <><LockKeyhole size={15} aria-hidden="true"/>Khóa liên kết</>}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <OversightPager size={PAGE_SIZE} showRange={false} page={page} total={totalLinks} onChange={setPage}/>
          </>
        )}
      </section>
      </div>

      {detailLink && <Modal isOpen onClose={()=>setDetailLink(null)} title="Thông tin liên kết" subtitle={detailLink.shortCode} maxWidth="lg" stickyHeader><dl className="referral-detail-facts">{[['Tiêu đề',detailLink.label],['Sản phẩm',detailLink.product?.title],['Cửa hàng',detailLink.store?.name],['KOL',detailLink.collaborator?.fullName],['Kênh',detailLink.channel],['UTM source',detailLink.utmSource],['UTM medium',detailLink.utmMedium],['UTM campaign',detailLink.utmCampaign],['UTM content',detailLink.utmContent],['Ngày tạo',new Date(detailLink.createdAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'})],['Hết hạn',detailLink.expiresAt?new Date(detailLink.expiresAt).toLocaleString('vi-VN',{timeZone:'Asia/Ho_Chi_Minh'}):'Không thiết lập']].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value||'Chưa có thông tin'}</dd></div>)}</dl></Modal>}

      {isBlockModalOpen && selectedLinkToBlock && (
        <Modal isOpen title="Khóa liên kết tiếp thị" icon={<LockKeyhole size={19}/>}
          maxWidth="2xl" className="link-lock-dialog" stickyHeader bodyClassName="p-4 sm:p-5"
          onClose={() => { if (!isSubmittingBlock) setIsBlockModalOpen(false); }}
          footer={<div className="flex justify-end gap-2">
            <button type="button" disabled={isSubmittingBlock} onClick={() => setIsBlockModalOpen(false)}>Hủy</button>
            <button type="submit" form="block-referral-form" disabled={isSubmittingBlock || blockReason.trim().length < 5 || blockReason.trim().length > 255}>
              {isSubmittingBlock ? <Loader2 size={16} className="animate-spin"/> : <LockKeyhole size={16}/>}
              {isSubmittingBlock ? 'Đang khóa…' : 'Khóa liên kết'}
            </button>
          </div>}>
          <form id="block-referral-form" onSubmit={(event) => { event.preventDefault(); void handleConfirmBlock(); }}>
            <section className="lock-product">
              <div className="flex items-center gap-3">
                <div className="lock-thumbnail">
                  <ShoppingBag size={22} aria-hidden="true"/>
                  {selectedLinkToBlock.product?.imageUrl && <img src={selectedLinkToBlock.product.imageUrl} alt="" onError={event => { event.currentTarget.hidden = true; }} />}
                </div>
                <div className="min-w-0">
                  <h4>{selectedLinkToBlock.product?.title || 'Chưa có thông tin sản phẩm'}</h4>
                  <p><Store size={14}/>{selectedLinkToBlock.store?.name || 'Chưa có thông tin cửa hàng'}</p>
                </div>
              </div>
              <dl>
                <div><dt>KOL tiếp thị</dt><dd>{selectedLinkToBlock.collaborator?.fullName || 'Chưa cập nhật'}</dd></div>
                <div><dt>Mã liên kết</dt><dd>
                  <code>{selectedLinkToBlock.shortCode}</code>
                  <button type="button" aria-label="Sao chép liên kết đang chọn" onClick={() => void handleCopy(selectedLinkToBlock.shortCode, publicWebsiteUrl('/r/' + selectedLinkToBlock.shortCode))}>
                    {copiedCode === selectedLinkToBlock.shortCode ? <CheckCircle2 size={15}/> : <Copy size={15}/>}
                  </button>
                </dd></div>
              </dl>
            </section>
            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="admin-referral-block-reason">Lý do khóa <span className="text-[#DC2626]">*</span></label>
                <span className="text-xs tabular-nums text-[#7D715E]">{blockReason.length}/255</span>
              </div>
              <textarea id="admin-referral-block-reason" required minLength={5} maxLength={255} rows={4}
                value={blockReason} onChange={event => setBlockReason(event.target.value)}
                placeholder="Nhập lý do khóa liên kết (ít nhất 5 ký tự)…"/>
            </div>
            <p className="lock-notice"><Info size={16}/>Liên kết sẽ ngừng hoạt động ngay khi bạn xác nhận khóa.</p>
          </form>
        </Modal>
      )}
      {unblockLink && <Modal isOpen title="Mở khóa liên kết" maxWidth="lg" stickyHeader onClose={() => { if (!unblocking) setUnblockLink(null); }} footer={<div className="flex justify-end gap-2"><button type="button" disabled={unblocking} onClick={() => setUnblockLink(null)} className="h-10 rounded-lg border border-[#EAE4D7] px-4 text-sm">Hủy</button><button type="button" disabled={unblocking} onClick={() => void handleUnblock()} className="h-10 rounded-lg bg-[#C59B58] px-4 text-sm font-semibold text-[#231D15] disabled:opacity-50">{unblocking ? 'Đang mở khóa…' : 'Mở khóa liên kết'}</button></div>}><p className="text-sm leading-6">Cho phép liên kết <strong className="font-mono">{unblockLink.shortCode}</strong> hoạt động trở lại.</p></Modal>}

    </div>
  );
}


type ChannelStats = { count: number; clicks: number; orders: number };

function ChannelReport({channels, close}: {channels: Map<string, ChannelStats>; close: () => void}) {
  const total = {count: 0, clicks: 0, orders: 0};
  for (const row of channels.values()) {
    total.count += row.count;
    total.clicks += row.clicks;
    total.orders += row.orders;
  }
  const number = (value: number) => value.toLocaleString('vi-VN');
  const rate = ({orders, clicks}: ChannelStats) => clicks
    ? (orders / clicks).toLocaleString('vi-VN', {style:'percent', maximumFractionDigits:2})
    : '—';
  const rows = [...channels].sort(([,a], [,b]) => b.orders - a.orders || b.clicks - a.clicks);
  const label = (name: string) => ({
    TIKTOK:'TikTok', FACEBOOK:'Facebook', YOUTUBE:'YouTube', INSTAGRAM:'Instagram',
    ZALO:'Zalo', THREADS:'Threads', TELEGRAM:'Telegram', SHOPEE_VIDEO:'Shopee Video',
    LEMON8:'Lemon8', OTHER:'Khác', 'Chưa gắn':'Chưa gắn kênh',
  } as Record<string,string>)[name] || name;
  const [first, best] = rows[0];
  const share = total.orders ? best.orders / total.orders : 0;
  const tied = rows[1]?.[1].orders === best.orders;
  return <Modal isOpen title="Hiệu suất kênh" icon={<BarChart3 size={20}/>}
    subtitle={number(total.count) + ' liên kết theo bộ lọc hiện tại'} onClose={close}
    maxWidth="4xl" stickyHeader className="channel-dialog" bodyClassName="p-4 sm:p-5">
    <div className="channel-overview">
      <div className="channel-lead">
        <div className="channel-ring" aria-hidden="true"
          style={{background: `conic-gradient(#c59b58 ${share * 100}%, #eae4d7 0)`}}>
          <b>{total.orders ? share.toLocaleString('vi-VN',{style:'percent',maximumFractionDigits:1}) : '—'}</b>
        </div>
        <div>
          <span>{!total.orders ? 'Đơn hàng' : tied ? 'Đồng hạng về số đơn' : 'Nhiều đơn nhất'}</span>
          <h4>{total.orders ? label(first) : 'Chưa có đơn hàng'}</h4>
          {total.orders > 0 && <p>{number(best.orders)} trên {number(total.orders)} đơn hàng</p>}
        </div>
      </div>
      <div className="channel-totals">
        <div><span><MousePointerClick/>Lượt nhấp</span><b>{number(total.clicks)}</b></div>
        <div><span><ShoppingBag/>Đơn hàng</span><b>{number(total.orders)}</b></div>
        <div><span><TrendingUp/>Chuyển đổi</span><strong>{rate(total)}</strong></div>
      </div>
    </div>
    <h4 className="channel-caption">So sánh theo kênh</h4>
    <div className="channel-report">
      <table aria-label="Hiệu suất theo kênh">
        <thead><tr><th>Kênh</th><th>Liên kết</th><th>Lượt nhấp</th><th>Đơn hàng</th><th>Tỷ lệ chuyển đổi</th></tr></thead>
        <tbody>{rows.map(([name,data]) => {
          const Icon = ({TIKTOK:Music2,FACEBOOK:Users,YOUTUBE:PlaySquare,INSTAGRAM:Camera} as Record<string, typeof Globe>)[name] || Globe;
          return <tr key={name}>
            <th scope="row"><span><Icon size={17}/>{label(name)}</span></th>
            <td data-label="Liên kết">{number(data.count)}</td>
            <td data-label="Lượt nhấp">{number(data.clicks)}</td>
            <td data-label="Đơn hàng">{number(data.orders)}</td>
            <td data-label="Tỷ lệ chuyển đổi"><strong>{rate(data)}</strong></td>
          </tr>;
        })}</tbody>
      </table>
    </div>
    <p className="channel-note"><Info size={15}/>Tỷ lệ chuyển đổi = số đơn hàng không bị hủy / số lượt nhấp.</p>
  </Modal>;
}
