import { resolvePublicAppUrl } from '../../common/public-app-url';
import { Injectable, Logger } from '@nestjs/common';
import * as nodemailer from 'nodemailer';
import {
  renderOrderConfirmationEmail,
  type OrderConfirmationEmailInput,
} from './order-confirmation-email';

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor() {
    const user = process.env.GMAIL_USER || process.env.SMTP_USER;
    const pass = process.env.GMAIL_PASS || process.env.SMTP_PASS;

    if (user && pass) {
      this.transporter = nodemailer.createTransport({
        service: 'gmail',
        auth: { user, pass },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 10000,
      });
      this.logger.log(
        `Nodemailer Gmail Transporter initialized with account: ${user}`,
      );
    } else {
      this.logger.log(
        'Nodemailer using console mode (GMAIL_USER/GMAIL_PASS not provided). Emails will be logged to console.',
      );
    }
  }

  async sendOrderConfirmation(
    input: OrderConfirmationEmailInput,
  ): Promise<boolean> {
    const webUrl =
      resolvePublicAppUrl(process.env.PUBLIC_APP_URL, process.env.PUBLIC_WEB_URL, process.env.FRONTEND_URL);
    const message = renderOrderConfirmationEmail(input, webUrl);
    return this.sendMail(
      input.email,
      message.subject,
      message.html,
      message.text,
      true,
    );
  }

  async sendStaffAppointment(input: {email: string; fullName: string; role: string; storeName?: string; activationUrl: string; loginUrl: string}) {
    const role = input.role === 'SHOP_MANAGER' ? 'Quản lý cửa hàng' : 'Vận hành hệ thống';
    const scope = input.storeName || 'Toàn hệ thống';
    const escape = (value: string) => this.escapeHtml(value);
    const subject = '[SCANMS] Thông báo bổ nhiệm nhân sự nội bộ';
    const text = `Xin chào ${input.fullName},\nBạn đã được bổ nhiệm làm ${role}.\nPhạm vi phụ trách: ${scope}.\nTài khoản: ${input.email}\nThiết lập mật khẩu: ${input.activationUrl}\nLiên kết chỉ dùng một lần, hết hạn sau 24 giờ.\nĐăng nhập: ${input.loginUrl}\nNếu liên kết hết hạn hoặc bạn không nhận công việc này, vui lòng liên hệ Admin. Không chia sẻ liên kết này với người khác.`;
    const html = `<div style="background:#FAF8F5;padding:24px;font-family:Arial,sans-serif;color:#1A1612"><div style="max-width:580px;margin:auto;background:white;border:1px solid #EAE4D7;border-radius:4px;padding:28px"><p style="color:#B88E4F;font-weight:bold;letter-spacing:2px">SCANMS</p><h2 style="font-size:22px">Thông báo bổ nhiệm nhân sự</h2><p>Xin chào <strong>${escape(input.fullName)}</strong>,</p><p>Bạn đã được bổ nhiệm tham gia đội ngũ nhân sự nội bộ.</p><div style="padding:16px;background:#FBF5EB;border:1px solid #EEDFC6;line-height:1.8"><div>Vai trò: <strong>${role}</strong></div><div>Phụ trách: <strong>${escape(scope)}</strong></div><div>Tài khoản: ${escape(input.email)}</div></div><p style="margin:24px 0"><a href="${escape(input.activationUrl)}" style="display:inline-block;background:#C59B58;color:#231D15;text-decoration:none;padding:13px 20px;font-weight:bold;border-radius:3px">Thiết lập mật khẩu</a></p><p style="font-size:13px;color:#7D715E;line-height:1.7">Liên kết chỉ dùng một lần và hết hạn sau <strong>24 giờ</strong>. Không chia sẻ liên kết này. Nếu liên kết hết hạn hoặc bạn không nhận công việc này, hãy liên hệ Admin.</p><p style="font-size:13px"><a href="${escape(input.loginUrl)}" style="color:#805B27">Đăng nhập SCANMS</a></p></div></div>`;
    return this.sendMail(input.email, subject, html, text, true);
  }

  async sendPayoutStatement(
    email: string,
    statement: {
      id: string;
      gross: string;
      tax: string;
      net: string;
      bankRef: string;
      sandbox?: boolean;
    },
  ) {
    const text = `${statement.sandbox ? 'BIDV SANDBOX - Kết quả thử nghiệm trong SCANMS, không chuyển tiền ngoài đời.\n' : ''}SCANMS - Bảng kê chi trả ${statement.id}\nThu nhập trước thuế: ${statement.gross} VND\nThuế khấu trừ: ${statement.tax} VND\n${statement.sandbox ? 'Thực chi thử nghiệm' : 'Thực nhận'}: ${statement.net} VND\n${statement.sandbox ? 'Mã thử nghiệm SCANMS' : 'Mã ngân hàng'}: ${statement.bankRef}\nXem bảng kê tại Ví đối tác SCANMS.`;
    return this.sendMail(
      email,
      statement.sandbox ? '[SCANMS · Sandbox] Đã duyệt yêu cầu rút tiền thử nghiệm' : '[SCANMS] Đã chi trả thu nhập đối tác',
      `<div style="font-family:Arial;color:#1A1612"><h2 style="color:#B88E4F">SCANMS · Thu nhập đối tác</h2><pre style="white-space:pre-wrap">${this.escapeHtml(text)}</pre></div>`,
      text,
      true,
    );
  }
  /**
   * Gửi mã OTP xác thực đăng ký tài khoản
   */
  async sendRegistrationOtp(email: string, otp: string) {
    const subject = '🔐 [SCANMS] Mã xác thực đăng ký tài khoản';
    const html = `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: #FAF6F0; padding: 30px; color: #2C2114;">
        <div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #E8DCCB; padding: 32px; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 24px;">
            <span style="font-size: 24px; font-weight: 800; color: #9E7933; letter-spacing: -0.5px;">SCANMS</span>
            <p style="font-size: 11px; color: #7A6F64; margin: 4px 0 0; text-transform: uppercase; font-weight: 700;">Hệ thống quản lý mạng lưới CTV & Tiếp thị liên kết</p>
          </div>

          <h2 style="font-size: 20px; font-weight: 800; margin: 0 0 12px; text-align: center;">Mã xác thực đăng ký tài khoản</h2>
          <p style="font-size: 13.5px; line-height: 1.6; color: #52525B; margin: 0 0 24px; text-align: center;">
            Cảm ơn bạn đã đăng ký tham gia mạng lưới tiếp thị SCANMS. Sử dụng mã OTP dưới đây để hoàn tất việc xác thực tài khoản của bạn:
          </p>

          <div style="background: #F5E7CC; border: 1.5px dashed #9E7933; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 24px;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #9E7933;">${otp}</span>
            <p style="margin: 6px 0 0; font-size: 12px; color: #7A6F64;">Mã có hiệu lực trong vòng 5 phút</p>
          </div>

          <p style="font-size: 12px; color: #7A6F64; line-height: 1.5; margin: 0;">
            * Lưu ý bảo mật: Tuyệt đối không chia sẻ mã này cho bất kỳ ai, kể cả nhân viên hỗ trợ của hệ thống SCANMS.
          </p>
        </div>
      </div>
    `;

    await this.sendMail(
      email,
      subject,
      html,
      `Mã OTP xác thực của bạn là: ${otp}`,
    );
  }

  /**
   * Gửi mã OTP khôi phục mật khẩu khi người dùng bấm Quên mật khẩu
   */
  async sendForgotPasswordOtp(email: string, otp: string) {
    const subject = '🔑 [SCANMS] Mã xác thực khôi phục mật khẩu tài khoản';
    const html = `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: #FAF8F5; padding: 30px; color: #1A1612;">
        <div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #EAE4D7; padding: 32px; box-shadow: 0 4px 20px rgba(0,0,0,0.04);">
          <div style="text-align: center; margin-bottom: 24px;">
            <span style="font-size: 24px; font-weight: 800; color: #B88E4F; letter-spacing: -0.5px;">SCANMS</span>
            <p style="font-size: 11px; color: #7D715E; margin: 4px 0 0; text-transform: uppercase; font-weight: 700;">Hệ thống bảo mật tài khoản & xác thực hai lớp</p>
          </div>

          <h2 style="font-size: 20px; font-weight: 800; margin: 0 0 12px; text-align: center; color: #1A1612;">Khôi phục mật khẩu tài khoản</h2>
          <p style="font-size: 13.5px; line-height: 1.6; color: #52525B; margin: 0 0 24px; text-align: center;">
            Hệ thống nhận được yêu cầu đặt lại mật khẩu cho tài khoản liên kết với email này. Sử dụng mã OTP bảo mật bên dưới để tiến hành đổi mật khẩu mới:
          </p>

          <div style="background: #FBF5EB; border: 1.5px dashed #C59B58; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 24px;">
            <span style="font-size: 34px; font-weight: 800; letter-spacing: 8px; color: #B88E4F;">${otp}</span>
            <p style="margin: 6px 0 0; font-size: 12px; color: #7D715E; font-weight: 600;">Mã có hiệu lực chính xác trong vòng 5 phút (300 giây)</p>
          </div>

          <p style="font-size: 12px; color: #DC2626; line-height: 1.5; margin: 0 0 10px; font-weight: 600;">
            ⚠️ Lưu ý an toàn: Không cung cấp mã OTP này cho bất kỳ ai. Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email hoặc đổi mật khẩu ngay để bảo vệ tài khoản.
          </p>
        </div>
      </div>
    `;

    await this.sendMail(
      email,
      subject,
      html,
      `Mã OTP khôi phục mật khẩu của bạn là: ${otp} (hiệu lực 5 phút)`,
    );
  }

  /**
   * Gửi thông báo bảo mật khi có người đăng nhập vào tài khoản
   */
  async sendLoginSecurityAlert(
    email: string,
    fullName: string,
    meta: { ipAddress?: string; userAgent?: string; time: string },
  ) {
    const subject = '🛡️ [SCANMS Cảnh Báo Bảo Mật] Phát hiện lượt đăng nhập mới';
    const html = `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: #FAF6F0; padding: 30px; color: #2C2114;">
        <div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #E8DCCB; padding: 32px; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 24px;">
            <span style="font-size: 24px; font-weight: 800; color: #9E7933; letter-spacing: -0.5px;">SCANMS</span>
            <p style="font-size: 11px; color: #7A6F64; margin: 4px 0 0; text-transform: uppercase; font-weight: 700;">Hệ thống an ninh & đối soát tự động</p>
          </div>

          <h2 style="font-size: 20px; font-weight: 800; margin: 0 0 8px; text-align: center;">Thông báo đăng nhập tài khoản</h2>
          <p style="font-size: 13.5px; line-height: 1.6; color: #52525B; margin: 0 0 20px; text-align: center;">
            Xin chào <strong>${fullName}</strong>, tài khoản của bạn vừa được đăng nhập thành công vào hệ thống SCANMS.
          </p>

          <div style="background: #FAF6F0; border-radius: 10px; border: 1px solid #E8DCCB; padding: 16px; margin-bottom: 20px; font-size: 13px;">
            <p style="margin: 0 0 8px;"><strong>⏱ Thời gian:</strong> ${meta.time}</p>
            <p style="margin: 0 0 8px;"><strong>🌐 Địa chỉ IP:</strong> ${meta.ipAddress || '127.0.0.1'}</p>
            <p style="margin: 0;"><strong>💻 Thiết bị:</strong> ${meta.userAgent || 'Trình duyệt Web'}</p>
          </div>

          <p style="font-size: 12.5px; color: #B91C1C; line-height: 1.5; margin: 0;">
            Nếu bạn không thực hiện hành động này, vui lòng truy cập ngay vào hệ thống để đổi mật khẩu và liên hệ đội ngũ bảo mật SCANMS để khóa phiên làm việc.
          </p>
        </div>
      </div>
    `;

    await this.sendMail(
      email,
      subject,
      html,
      `Tài khoản SCANMS của bạn vừa được đăng nhập vào lúc ${meta.time} từ IP ${meta.ipAddress || '127.0.0.1'}.`,
    );
  }

  /**
   * Gửi mã OTP xác thực hủy đơn hàng cho khách mua hàng
   */
  async sendOrderCancellationOtp(
    email: string,
    otp: string,
    orderCode: string,
  ) {
    const subject = `🔐 [SCANMS] Mã OTP xác thực hủy đơn hàng ${orderCode}`;
    const html = `
      <div style="font-family: 'Plus Jakarta Sans', Arial, sans-serif; background: #FAF8F5; padding: 30px; color: #1A1612;">
        <div style="max-width: 520px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #EAE4D7; padding: 32px; box-shadow: 0 4px 20px rgba(0,0,0,0.05);">
          <div style="text-align: center; margin-bottom: 24px;">
            <span style="font-size: 24px; font-weight: 800; color: #C59B58; letter-spacing: -0.5px;">SCANMS</span>
            <p style="font-size: 11px; color: #7D715E; margin: 4px 0 0; text-transform: uppercase; font-weight: 700;">Hệ thống đặt hàng nhanh & Tiếp thị liên kết</p>
          </div>

          <h2 style="font-size: 20px; font-weight: 800; margin: 0 0 12px; text-align: center; color: #1A1612;">Mã xác thực hủy đơn hàng</h2>
          <p style="font-size: 13.5px; line-height: 1.6; color: #7D715E; margin: 0 0 24px; text-align: center;">
            Hệ thống nhận được yêu cầu hủy đơn hàng <strong>${orderCode}</strong>. Sử dụng mã OTP dưới đây để hoàn tất việc xác thực hủy đơn:
          </p>

          <div style="background: #FBF5EB; border: 1.5px dashed #C59B58; border-radius: 12px; padding: 18px; text-align: center; margin-bottom: 24px;">
            <span style="font-size: 32px; font-weight: 800; letter-spacing: 8px; color: #B88E4F;">${otp}</span>
            <p style="margin: 6px 0 0; font-size: 12px; color: #7D715E;">Mã có hiệu lực trong vòng 5 phút (300 giây)</p>
          </div>

          <p style="font-size: 12px; color: #7D715E; line-height: 1.5; margin: 0;">
            * Nếu bạn không thực hiện yêu cầu này, vui lòng bỏ qua email. Đơn hàng của bạn vẫn sẽ được giữ nguyên trạng thái xử lý bình thường.
          </p>
        </div>
      </div>
    `;

    await this.sendMail(
      email,
      subject,
      html,
      `Mã OTP xác thực hủy đơn hàng ${orderCode} của bạn là: ${otp} (Hiệu lực 5 phút).`,
    );
  }

  /**
   * Dispatch tin nhắn SMS/ZNS chứa OTP xác thực hủy đơn tới SĐT
   */
  async sendOrderCancellationSms(
    phoneNumber: string,
    otp: string,
    orderCode: string,
  ) {
    const smsContent = `[SCANMS] Ma OTP xac thuc huy don hang ${orderCode} la: ${otp}. Hieu luc trong 5 phut. Khong chia se ma cho bat ky ai.`;
    console.log('\n======================================================');
    console.log(
      `📱 [SCANMS SMS/ZNS DISPATCHER] Gửi tin nhắn tới SĐT: ${phoneNumber}`,
    );
    console.log(`Nội dung: ${smsContent}`);
    console.log('======================================================\n');
  }

  /**
   * Gửi mã OTP xác minh đổi / thêm mật khẩu mới cho tài khoản (Chuẩn SCANMS)
   */
  async sendPasswordSecurityOtp(
    email: string,
    fullName: string,
    otp: string,
    meta: {
      ipAddress?: string;
      userAgent?: string;
      time: string;
      location?: string;
    },
  ) {
    const maskedAccount =
      email.length > 5 ? `${email.slice(0, 2)}***${email.slice(-6)}` : email;
    const subject = `[SCANMS] ${otp} là mã xác thực OTP của bạn`;
    const html = `
      <div style="font-family: Arial, sans-serif; background: #FAF8F5; padding: 30px; color: #1A1612;">
        <div style="max-width: 500px; margin: 0 auto; background: #FFFFFF; border-radius: 16px; border: 1px solid #EAE4D7; padding: 32px; box-shadow: 0 4px 20px rgba(0,0,0,0.04);">
          <div style="text-align: center; margin-bottom: 24px;">
            <span style="font-size: 26px; font-weight: 800; color: #C59B58; letter-spacing: -0.5px;">SCANMS</span>
            <p style="font-size: 11px; color: #7D715E; margin: 4px 0 0; text-transform: uppercase; font-weight: 700;">Hệ Thống Quản Lý Tiếp Thị Liên Kết & Bán Hàng</p>
          </div>

          <h2 style="font-size: 18px; font-weight: 800; margin: 0 0 12px; text-align: center; color: #1A1612;">
            Mã xác thực bảo mật tài khoản
          </h2>
          <p style="font-size: 13.5px; line-height: 1.6; color: #52525B; margin: 0 0 20px; text-align: center;">
            Xin chào <strong>${this.escapeHtml(fullName || maskedAccount)}</strong>, bạn đang thực hiện xác minh để cập nhật mật khẩu cho tài khoản <strong>${maskedAccount}</strong>.
          </p>

          <div style="background: #FBF5EB; border: 2px dashed #C59B58; border-radius: 12px; padding: 20px; text-align: center; margin: 24px 0;">
            <p style="margin: 0 0 8px; font-size: 12px; color: #7D715E; text-transform: uppercase; font-weight: 600; letter-spacing: 1px;">Mã OTP của bạn:</p>
            <span style="font-size: 36px; font-weight: 900; letter-spacing: 10px; color: #B88E4F; font-family: monospace;">${otp}</span>
            <p style="margin: 8px 0 0; font-size: 12px; color: #7D715E;">(Mã có hiệu lực trong vòng 5 phút)</p>
          </div>

          <p style="font-size: 12px; color: #7D715E; line-height: 1.6; margin: 0 0 20px; text-align: center;">
            Để bảo mật tài khoản, vui lòng không chia sẻ mã xác thực này cho bất kỳ ai khác.
          </p>

          <div style="border-top: 1px solid #EAE4D7; padding-top: 16px; font-size: 11.5px; color: #A89F91; text-align: center;">
            Đây là email tự động gửi từ hệ thống SCANMS. Vui lòng không trả lời thư này.
          </div>
        </div>
      </div>
    `;

    await this.sendMail(
      email,
      subject,
      html,
      `Mã OTP xác thực thêm/đổi mật khẩu SCANMS của bạn là: ${otp} (Hiệu lực 5 phút).`,
      true,
    );
  }

  /**
   * Phương thức chung gửi email hoặc fallback ra console đẹp mắt
   */
  private async sendMail(
    to: string,
    subject: string,
    html: string,
    textFallback: string,
    requireDelivery = false,
  ): Promise<boolean> {
    const sender =
      process.env.GMAIL_USER || process.env.SMTP_USER || 'no-reply@scanms.vn';
    if (this.transporter) {
      try {
        const result = await this.transporter.sendMail({
          from: { name: 'SCANMS', address: sender },
          to,
          replyTo: sender,
          subject,
          text: textFallback,
          html,
          ...(!requireDelivery
            ? {
                priority: 'high' as const,
                headers: {
                  'X-Priority': '1',
                  'X-MSMail-Priority': 'High',
                  Importance: 'high',
                },
              }
            : {}),
        });
        if (
          requireDelivery &&
          !(result.accepted || []).some(
            (recipient: string | { address: string }) =>
              (typeof recipient === 'string'
                ? recipient
                : recipient.address
              ).toLowerCase() === to.trim().toLowerCase(),
          )
        ) {
          throw new Error('SMTP_RECIPIENT_NOT_ACCEPTED');
        }
        this.logger.log(
          `SMTP accepted email | Message-ID: ${result.messageId || 'unavailable'}`,
        );
        return true;
      } catch (err: any) {
        this.logger.error(
          `SMTP send failed | Code: ${err.code || 'DELIVERY_FAILED'} | Response: ${err.responseCode || 'unavailable'}`,
        );
        if (requireDelivery)
          throw new Error('Không gửi được email xác nhận đơn hàng.');
      }
    }

    if (requireDelivery)
      throw new Error('Dịch vụ gửi email chưa được cấu hình.');

    // Console Logging Mode (Dev / Demo)
    console.log('\n======================================================');
    console.log(`📧 [SCANMS EMAIL DISPATCHER] ${subject}`);
    console.log(`Gửi tới: ${to}`);
    console.log(`Nội dung: ${textFallback}`);
    console.log('======================================================\n');
    return false;
  }

  private escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => {
      const entities: Record<string, string> = {
        '&': '&amp;',
        '<': '&lt;',
        '>': '&gt;',
        '"': '&quot;',
        "'": '&#039;',
      };
      return entities[character];
    });
  }
}
