import { AuditRecordDialog } from './AuditRecordDialog';
import { auditActivity, getRoleLabel } from './auditBusiness';
import { SecurityActions, type SecurityPeriod } from './SecurityActions';
import { handleAvatarImageError } from "@/utils/image-fallback.utils";
import { useState, useEffect, useCallback, useRef } from "react";
import {
  ShieldCheck,
  Search,
  Download,
  Clock,
  AlertTriangle,
  Info,
  DollarSign,
  Lock,
  Layers,
  FileText,
  X,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
} from "lucide-react";
import { toast } from "../../utils/toast";
import {
  auditService,
  type AuditLogItem,
  type AuditStats,
  type AuditCategory,
  type AuditSeverity,
} from "../../services/audit.service";
import { FilterMenu } from "@/components/common/FilterMenu";
import "./oversight-layout.css";
import { StatCard } from "../../components/ui/StatCard";

export const AuditLogsPage = ({actions}: {actions: HTMLDivElement | null}) => {
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [stats, setStats] = useState<AuditStats | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [statsError, setStatsError] = useState("");

  // Filters
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedSeverity, setSelectedSeverity] = useState<string>("ALL");
  const [selectedTimeframe, setSelectedTimeframe] = useState<SecurityPeriod>('30d');
  const [searchKeyword, setSearchKeyword] = useState<string>("");
  const [debouncedKeyword, setDebouncedKeyword] = useState<string>("");

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [totalCount, setTotalCount] = useState<number>(0);
  const pageSize = 10;

  // Selected Log for Modal
  const [selectedLog, setSelectedLog] = useState<AuditLogItem | null>(null);
  const logSequence = useRef(0);
  const statsSequence = useRef(0);
  const exportLock = useRef(false);

  // Debounce search keyword
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedKeyword(searchKeyword);
      setCurrentPage(1);
    }, 400);
    return () => clearTimeout(timer);
  }, [searchKeyword]);

  // Load Action metadata & Stats
  const loadStatsAndActions = useCallback(async () => {
    const request = ++statsSequence.current;
    setStats(null);
    setStatsError("");
    try {
      const statsRes = await auditService.getAuditStats(selectedTimeframe);
      if (request !== statsSequence.current) return;
      setStats(statsRes);
    } catch (err: any) {
      if (request === statsSequence.current)
        setStatsError(
          "Chưa tải được thống kê kiểm toán. Bảng sự kiện vẫn có thể tra cứu độc lập.",
        );
      console.error("Lỗi khi tải metadata kiểm toán:", err);
    }
  }, [selectedTimeframe]);

  // Load Logs
  const loadLogs = useCallback(async () => {
    const request = ++logSequence.current;
    setLoading(true);
    setError(null);
    try {
      const params: any = {
        page: currentPage,
        limit: pageSize,
      };

      if (selectedCategory === "INTERACTIONS") params.action = "HTTP_POST_PublicProductsController_trackAnalytics";
      else if (selectedCategory !== "ALL") params.category = selectedCategory as AuditCategory;
      if (selectedSeverity !== "ALL") {
        params.severity = selectedSeverity as AuditSeverity;
      }
      if (debouncedKeyword.trim()) {
        params.keyword = debouncedKeyword.trim();
      }

      // Timeframe dates
      const now = new Date();
      if (selectedTimeframe === "24h") {
        params.startDate = new Date(
          now.getTime() - 24 * 60 * 60 * 1000,
        ).toISOString();
      } else if (selectedTimeframe === "7d") {
        params.startDate = new Date(
          now.getTime() - 7 * 24 * 60 * 60 * 1000,
        ).toISOString();
      } else if (selectedTimeframe === "30d") {
        params.startDate = new Date(
          now.getTime() - 30 * 24 * 60 * 60 * 1000,
        ).toISOString();
      }

      const res = await auditService.getAuditLogs(params);
      if (request !== logSequence.current) return;
      setLogs(res.items || []);
      setTotalPages(res.pagination?.totalPages || 1);
      setTotalCount(res.pagination?.total || 0);
    } catch (err: any) {
      if (request !== logSequence.current) return;
      console.error("Lỗi khi tải danh sách Audit Logs:", err);
      setError(
        err.response?.data?.message ||
          err.message ||
          "Không thể tải nhật ký kiểm toán",
      );
    } finally {
      if (request === logSequence.current) setLoading(false);
    }
  }, [
    currentPage,
    selectedCategory,
    selectedSeverity,
    debouncedKeyword,
    selectedTimeframe,
  ]);

  useEffect(() => {
    loadStatsAndActions();
    return () => {
      statsSequence.current += 1;
    };
  }, [loadStatsAndActions]);

  useEffect(() => {
    loadLogs();
    return () => {
      logSequence.current += 1;
    };
  }, [loadLogs]);

  // Export CSV Handler
  const handleExportCsv = async () => {
    if (exportLock.current) return;
    exportLock.current = true;
    setExporting(true);
    try {
      const params: any = {};
      if (selectedCategory === "INTERACTIONS") params.action = "HTTP_POST_PublicProductsController_trackAnalytics";
      else if (selectedCategory !== "ALL") params.category = selectedCategory;
      if (selectedSeverity !== "ALL") params.severity = selectedSeverity;
      const days = { "24h": 1, "7d": 7, "30d": 30, all: null }[
        selectedTimeframe
      ];
      if (days !== null)
        params.startDate = new Date(Date.now() - days * 86400000).toISOString();
      if (debouncedKeyword.trim()) params.keyword = debouncedKeyword.trim();

      const blob = await auditService.exportAuditLogsCsv(params);
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `scanms_nhat_ky_hoat_dong_${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => window.URL.revokeObjectURL(url), 1000);
      document.body.removeChild(a);
    } catch (err: any) {
      toast.error("Xuất file nhật ký thất bại", {
        description: err.message || "Lỗi kết nối máy chủ.",
      });
    } finally {
      exportLock.current = false;
      setExporting(false);
    }
  };

  // Severity Badge Helper
  const renderSeverityBadge = (severity: AuditSeverity) => {
    switch (severity) {
      case "CRITICAL":
        return (
          <span className="inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#FECACA] bg-[#FEF2F2] px-2.5 text-[11px] font-semibold leading-none text-[#B91C1C]">
            <AlertTriangle className="w-3 h-3" />
            Khẩn cấp
          </span>
        );
      case "WARN":
        return (
          <span className="inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#EEDFC6] bg-[#FBF5EB] px-2.5 text-[11px] font-semibold leading-none text-[#8A642C]">
            <Clock className="w-3 h-3" />
            Cần lưu ý
          </span>
        );
      case "INFO":
      default:
        return (
          <span className="inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#EAE4D7] bg-[#FAF8F5] px-2.5 text-[11px] font-medium leading-none text-[#655A49]">
            <Info className="w-3 h-3" />
            Thông thường
          </span>
        );
    }
  };

  // Category Icon & Color
  const getCategoryInfo = (cat: AuditCategory) => {
    switch (cat) {
      case "AUTH":
        return {
          label: "Tài khoản & Đăng nhập",
          icon: Lock,
          color: "text-[#8A642C] bg-[#FBF5EB] border-[#EEDFC6]",
        };
      case "FINANCIAL":
        return {
          label: "Tiền & Hoa hồng",
          icon: DollarSign,
          color: "text-[#8A642C] bg-[#FBF5EB] border-[#EEDFC6]",
        };
      case "AI_SECURITY":
        return {
          label: "Bảo mật & Cảnh báo",
          icon: AlertTriangle,
          color: "text-[#B91C1C] bg-[#FEF2F2] border-[#FECACA]",
        };
      case "PRODUCT":
        return {
          label: "Hàng hóa & Sản phẩm",
          icon: Layers,
          color: "text-[#8A642C] bg-[#FBF5EB] border-[#EEDFC6]",
        };
      case "SAMPLE_CAMPAIGN":
        return {
          label: "Hàng mẫu & Chiến dịch",
          icon: FileText,
          color: "text-[#5F5547] bg-[#F3EFE6] border-[#EAE4D7]",
        };
      default:
        return {
          label: cat === "STORE" ? "Cửa hàng" : cat === "OTHER" ? "Khác" : "Hệ thống",
          icon: ShieldCheck,
          color: "text-[#5F5547] bg-[#FAF8F5] border-[#EAE4D7]",
        };
    }
  };

  return (
    <div
      id="audit-logs-page"
      className="w-full min-w-0 text-[#1A1612] flex flex-col gap-3 pb-8"
    >
      <SecurityActions target={actions} period={selectedTimeframe} label="Thời gian nhật ký"
        onPeriod={value => { setSelectedTimeframe(value); setCurrentPage(1); }}
        icon={Download} busy={exporting} action={exporting ? 'Đang xuất…' : 'Xuất CSV'} onAction={handleExportCsv}/>
      {statsError && (
        <p role="alert" className="m-0 text-xs text-[#DC2626]">
          {statsError}
          <button
            className="ml-2 underline"
            onClick={() => void loadStatsAndActions()}
          >
            Thử lại thống kê
          </button>
        </p>
      )}

      <div className="w-full min-w-0">
        {/* 2. 4 KPI Cards Chuẩn Hóa */}
        <div className="audit-summary-grid grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
          <StatCard
            title="Tổng hoạt động"
            value={stats?.totalEvents?.toLocaleString("vi-VN") || 0}
            trendText={`+${stats?.eventsToday || 0} hôm nay`}
            icon={<FileText className="w-4 h-4" />}
          />

          <StatCard
            title="Tiền & Hoa hồng"
            value={stats?.financialEventsCount?.toLocaleString("vi-VN") || 0}
            note="Duyệt rút tiền, trả thưởng, ví"
            icon={<DollarSign className="w-4 h-4" />}
          />

          <StatCard
            title="Bảo mật & Cảnh báo"
            value={stats?.securityEventsCount?.toLocaleString("vi-VN") || 0}
            note="Cảnh báo truy cập bất thường, khóa tài khoản"
            icon={<AlertTriangle className="w-4 h-4" />}
          />

          <StatCard
            title="Tài khoản & Đăng nhập"
            value={stats?.authEventsCount?.toLocaleString("vi-VN") || 0}
            note="Đăng nhập, xác minh, đổi quyền"
            icon={<Lock className="w-4 h-4" />}
          />
        </div>

        {/* Filters & Search Toolbar */}
        <div className="ops-panel security-list">
          <div className="ops-tools">
            <h2>Nhật ký hoạt động</h2>
            {/* Search Input */}
            <div className="relative min-w-0">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7D715E]" />
              <input
                aria-label="Tìm nhật ký"
                type="text"
                value={searchKeyword}
                onChange={(e) => setSearchKeyword(e.target.value)}
                placeholder="Tìm hoạt động, người thực hiện, email…"
                className="h-11 w-full rounded-xl border border-[#EAE4D7] bg-[#FAF8F5] pl-10 pr-10 text-sm text-[#1A1612] outline-none transition focus:border-[#C59B58] focus:bg-white"
              />
              {searchKeyword && (
                <button
                  aria-label="Xóa từ khóa"
                  onClick={() => setSearchKeyword("")}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-600 hover:text-stone-800"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <FilterMenu label="Nhóm hoạt động" value={selectedCategory}
              onChange={value => { setSelectedCategory(value); setCurrentPage(1); }}
              options={[['ALL','Hoạt động nghiệp vụ'],['AUTH','Tài khoản'],['FINANCIAL','Tài chính'],
                ['AI_SECURITY','Bảo mật'],['PRODUCT','Sản phẩm'],['SAMPLE_CAMPAIGN','Hàng mẫu & Chiến dịch'],
                ['STORE','Cửa hàng'],['SYSTEM','Hệ thống'],['OTHER','Khác'],['INTERACTIONS','Tương tác sản phẩm']]}/>
            <FilterMenu label="Mức độ nhật ký" value={selectedSeverity}
              onChange={value => { setSelectedSeverity(value); setCurrentPage(1); }}
              options={[['ALL','Tất cả mức độ'],['CRITICAL','Khẩn cấp'],['WARN','Cần lưu ý'],['INFO','Thông thường']]}/>
          </div>
          {error && (
            <div className="flex items-center gap-2 border-b border-[#FECACA] bg-[#FEF2F2] p-4 text-sm text-[#B91C1C]">
              <AlertTriangle className="w-4 h-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div
            className="audit-table-region w-full overflow-x-auto"
            role="region"
            aria-label="Nhật ký hoạt động"
          >
            <table className="audit-activity-table w-full table-fixed border-collapse text-left text-[13px]">
              <colgroup>
                <col style={{ width: "14%" }} />
                <col style={{ width: "28%" }} />
                <col style={{ width: "30%" }} />
                <col style={{ width: "14%" }} />
                <col style={{ width: "14%" }} />
              </colgroup>
              <thead className="h-11 border-b border-[#EAE4D7] bg-[#FAF8F5] text-xs font-medium text-[#7D715E]">
                <tr>
                  <th className="px-4 font-medium">Thời gian</th>
                  <th className="px-4 font-medium">Người thực hiện</th>
                  <th className="px-4 font-medium">Hành động</th>
                  <th className="px-4 font-medium">Mức độ</th>
                  <th className="px-4 text-right font-medium">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EAE4D7]">
                {loading ? (
                  <tr>
                    <td colSpan={5} className="p-10 text-center text-[#7D715E]">
                      Đang tải nhật ký…
                    </td>
                  </tr>
                ) : logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="p-10 text-center text-[#7D715E]">
                      {error
                        ? "Chưa tải được nhật ký"
                        : "Không có sự kiện phù hợp"}
                    </td>
                  </tr>
                ) : (
                  logs.map((log) => (
                    <tr
                      key={log.id}
                      className="h-[72px] cursor-pointer hover:bg-[#FBF5EB]/50"
                      onClick={() => setSelectedLog(log)}
                    >
                      <td data-label="Thời điểm" className="px-4 py-3 tabular-nums">
                        <strong className="block text-xs font-semibold">
                          {new Date(log.createdAt).toLocaleTimeString("vi-VN", {
                            timeZone: "Asia/Ho_Chi_Minh",
                          })}
                        </strong>
                        <span className="mt-1 block text-[11px] text-[#7D715E]">
                          {new Date(log.createdAt).toLocaleDateString("vi-VN", {
                            timeZone: "Asia/Ho_Chi_Minh",
                          })}
                        </span>
                      </td>
                      <td data-label="Người thực hiện" className="px-4 py-3">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#EAE4D7] bg-[#FBF5EB] text-xs text-[#8A642C]">
                            {log.actor.avatarUrl ? (
                              <img
                                src={log.actor.avatarUrl}
                                onError={handleAvatarImageError}
                                alt=""
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              log.actor.name?.[0] || "—"
                            )}
                          </div>
                          <div className="min-w-0">
                            <strong
                              className="block truncate text-[13px] font-semibold"
                              title={log.actor.name}
                            >
                              {log.actor.name}
                            </strong>
                            <span
                              className="mt-1 block truncate text-[11px] text-[#7D715E]"
                              title={log.actor.email}
                            >
                              {getRoleLabel(log.actor.role)}
                              {log.actor.email ? ` · ${log.actor.email}` : ""}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Hành động" className="px-4 py-3">
                        <strong className="audit-action-name" title={auditActivity(log)}>
                          {auditActivity(log)}
                        </strong>
                        <span className="mt-1 block text-[11px] text-[#7D715E]">
                          {getCategoryInfo(log.category).label}
                        </span>
                      </td>
                      <td data-label="Mức độ" className="px-4 py-3">
                        {renderSeverityBadge(log.severity)}
                      </td>
                      <td data-label="Thao tác" className="px-4 py-3 text-right">
                        <button
                          type="button"
                          aria-label="Xem chi tiết nhật ký"
                          className="inline-flex h-8 min-w-[88px] items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#EEDFC6] bg-white px-2.5 text-xs font-semibold leading-none text-[#8A642C] transition-colors hover:border-[#C59B58] hover:bg-[#FBF5EB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#B88E4F]"
                          onClick={(event) => {
                            event.stopPropagation();
                            setSelectedLog(log);
                          }}
                        >
                          Chi tiết <ArrowRight size={15} aria-hidden="true"/>
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination Controls */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 p-3.5 border-t border-[#EAE4D7] bg-white text-xs text-[#7D715E]">
            <span>{totalCount.toLocaleString("vi-VN")} sự kiện</span>
            <div className="ml-auto flex items-center gap-2">
              <button
                aria-label="Trang trước"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage <= 1 || loading}
                className="p-1.5 rounded-lg border border-[#EAE4D7] bg-white text-stone-700 hover:border-[#C59B58] disabled:opacity-40 transition-all cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-3 py-1 font-semibold text-[#1A1612]">
                Trang {currentPage} / {totalPages}
              </span>
              <button
                aria-label="Trang sau"
                onClick={() =>
                  setCurrentPage((p) => Math.min(totalPages, p + 1))
                }
                disabled={currentPage >= totalPages || loading}
                className="p-1.5 rounded-lg border border-[#EAE4D7] bg-white text-stone-700 hover:border-[#C59B58] disabled:opacity-40 transition-all cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>

      {selectedLog && (
        <AuditRecordDialog key={selectedLog.id} log={selectedLog}
          category={getCategoryInfo(selectedLog.category).label}
          onClose={() => setSelectedLog(null)} />
      )}
    </div>
  );
};

export default AuditLogsPage;
