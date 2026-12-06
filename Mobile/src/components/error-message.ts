const translations: Readonly<Record<string, string>> = {
  "internal server error": "Máy chủ đang gặp lỗi. Hãy thử lại sau.",
  "service unavailable": "Dịch vụ tạm thời gián đoạn. Hãy thử lại sau.",
  "forbidden": "Bạn không có quyền thực hiện thao tác này.",
  "forbidden resource": "Bạn không có quyền thực hiện thao tác này.",
  "unauthorized": "Phiên đăng nhập không hợp lệ. Hãy đăng nhập lại.",
  "too many requests": "Bạn đã gửi quá nhiều yêu cầu. Hãy thử lại sau ít phút.",
  "bad request": "Thông tin gửi lên chưa hợp lệ. Hãy kiểm tra và thử lại.",
  "network request failed": "Không kết nối được máy chủ. Hãy kiểm tra mạng và thử lại.",
  "failed to fetch": "Không kết nối được máy chủ. Hãy kiểm tra mạng và thử lại.",
};

function translateLine(message: string) {
  if (/^salesCommitment:\s*Too small:.*>=\s*5 characters/i.test(message)) {
    return "Nội dung cam kết phải có ít nhất 5 ký tự.";
  }
  if (/^(?:[\w.]+:\s*)?(?:invalid input: expected|too small: expected|too big: expected|invalid string:)/i.test(message)) {
    return "Thông tin nhập chưa đúng định dạng hoặc độ dài. Hãy kiểm tra các ô vừa điền.";
  }
  const key = message.trim().replace(/[.!]+$/, "").toLowerCase();
  return Object.hasOwn(translations, key) ? translations[key] : message;
}

export function messageOf(error: unknown) {
  if (typeof error === "object" && error !== null && "name" in error && error.name === "ZodError") {
    return "Phản hồi máy chủ chưa đúng cấu trúc. Hãy thử lại hoặc liên hệ nhóm phát triển.";
  }
  const message = typeof error === "string" ? error : error instanceof Error ? error.message : "";
  return message.trim() ? message.split("\n").map(translateLine).join("\n") : "Thao tác chưa thành công.";
}
