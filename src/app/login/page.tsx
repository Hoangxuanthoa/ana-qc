"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Đăng nhập bằng email + mật khẩu, giống ANA-RND. Phiên đăng nhập được giữ
// lâu trên máy (cookie Supabase ~400 ngày), QC không phải gõ lại mỗi lần mở app.
// "Ghi nhớ": app chỉ lưu EMAIL trên máy. Mật khẩu để iPhone/trình duyệt tự cất
// (Keychain) — ô nhập có name + autocomplete chuẩn để iPhone gợi ý lưu và tự điền.
const REMEMBER_KEY = "anaqc.loginEmail";
export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remember, setRemember] = useState(true);

  useEffect(() => {
    const saved = localStorage.getItem(REMEMBER_KEY);
    if (saved) setEmail(saved);
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    const { error } = await createClient().auth.signInWithPassword({ email: email.trim(), password });
    if (error) {
      setError("Email hoặc mật khẩu không đúng.");
      setLoading(false);
      return;
    }
    if (remember) localStorage.setItem(REMEMBER_KEY, email.trim());
    else localStorage.removeItem(REMEMBER_KEY);
    router.push("/");
    router.refresh();
  }

  const input =
    "h-12 w-full rounded-[10px] border border-line bg-card px-3 text-base text-ink outline-none focus:border-pri focus:ring-[3px] focus:ring-pri-soft";

  return (
    <main className="flex min-h-dvh items-center justify-center px-5 py-10">
      <form onSubmit={handleSubmit} className="flex w-full max-w-[360px] flex-col gap-6">
        <div className="flex flex-col items-center gap-3 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="Artex Nam An" className="h-10 w-auto" />
          <h1 className="text-2xl font-bold text-dark">ANA QC</h1>
          <p className="text-sm text-mute">Đăng nhập bằng tài khoản được cấp.</p>
        </div>

        {error && (
          <div className="rounded-[10px] bg-bad-soft px-3.5 py-2.5 text-sm font-semibold text-bad">{error}</div>
        )}

        <label className="flex flex-col gap-1">
          <span className="text-[13px] text-mute">Email</span>
          <input
            type="email"
            name="email"
            id="email"
            required
            autoComplete="username"
            autoCapitalize="none"
            inputMode="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={input}
          />
        </label>

        <label className="flex flex-col gap-1">
          <span className="text-[13px] text-mute">Mật khẩu</span>
          <div className="relative">
            <input
              type={showPw ? "text" : "password"}
              name="password"
              id="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${input} pr-16`}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              className="absolute inset-y-0 right-0 px-3 text-sm font-semibold text-pri"
            >
              {showPw ? "Ẩn" : "Hiện"}
            </button>
          </div>
        </label>

        <label className="-mt-2 flex items-center gap-2.5 text-sm text-ink">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => setRemember(e.target.checked)}
            className="h-5 w-5 accent-[var(--pri)]"
          />
          Ghi nhớ email trên máy này
        </label>

        <button
          type="submit"
          disabled={loading}
          className="h-12 rounded-[14px] bg-pri text-base font-bold text-white disabled:opacity-70"
        >
          {loading ? "Đang đăng nhập…" : "Đăng nhập"}
        </button>

        <p className="text-center text-[13px] text-mute">
          Khi iPhone hỏi “Lưu mật khẩu?”, bấm Lưu — lần sau chỉ cần chạm để tự điền.
        </p>
        <p className="text-center text-[13px] text-mute">Chưa có tài khoản? Liên hệ trưởng phòng để được cấp.</p>
      </form>
    </main>
  );
}
