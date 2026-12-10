// Signup validation: the same rules as Tichi, because both apps share one account (the API enforces them).
const USERNAME_RE = /^[\p{L}\p{N}_.]{4,32}$/u;

export function validateUsername(username: string): string | null {
  if (!USERNAME_RE.test(username.trim())) return "نام کاربری باید ۴ تا ۳۲ حرف یا عدد باشد (بدون فاصله؛ _ و . مجاز است)";
  return null;
}
