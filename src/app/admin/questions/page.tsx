"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { GRADE_GROUPS, STAGES } from "@/lib/grades";

type Q = { id: number; stage: number; level: string; text_fa: string; grade_group: string | null; year: number | null };

const th: React.CSSProperties = { padding: "10px 14px", textAlign: "right", borderBottom: "1px solid #334155", color: "#94a3b8", fontWeight: 600, fontSize: 13 };
const td: React.CSSProperties = { padding: "10px 14px", borderBottom: "1px solid #1e293b", fontSize: 14 };

export default function QuestionsPage() {
  const [questions, setQuestions] = useState<Q[]>([]);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [grade, setGrade] = useState("1-2");
  const [stage, setStage] = useState(1);
  const [deleting, setDeleting] = useState<number | null>(null);

  async function load() {
    setLoading(true);
    setFailed(false);
    try {
      setQuestions(await api<Q[]>("/api/v1/admin/questions", { admin: true }));
    } catch { setQuestions([]); setFailed(true); }
    setLoading(false);
  }

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    if (p.get("grade")) setGrade(p.get("grade")!);
    if (Number(p.get("stage"))) setStage(Number(p.get("stage")));
    load();
  }, []);

  // Same order as the game: the order the questions were added.
  const shown = questions.filter((q) => q.grade_group === grade && q.stage === stage).sort((a, b) => a.id - b.id);
  const countFor = (g: string) => questions.filter((q) => q.grade_group === g).length;
  const select: React.CSSProperties = { background: "#1e293b", color: "#f1f5f9", border: "1px solid #334155", borderRadius: 6, padding: "8px 10px", fontSize: 14 };

  async function handleDelete(id: number) {
    if (!confirm("این سوال حذف شود؟")) return;
    setDeleting(id);
    try { await api(`/api/v1/admin/questions/${id}`, { method: "DELETE", admin: true }); } catch { alert("حذف نشد"); }
    await load();
    setDeleting(null);
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700 }}>سوال‌ها</h1>
        <Link href={`/admin/questions/new?grade=${grade}&stage=${stage}`} style={{ background: "#6366f1", color: "#fff", padding: "8px 18px", borderRadius: 8, textDecoration: "none", fontSize: 14 }}>
          + افزودن سوال جدید
        </Link>
      </div>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginBottom: 16, alignItems: "center" }}>
        <select style={select} value={grade} onChange={(e) => setGrade(e.target.value)}>
          {GRADE_GROUPS.map((g) => <option key={g.id} value={g.id}>{g.label} ({countFor(g.id)})</option>)}
        </select>
        <select style={select} value={stage} onChange={(e) => setStage(Number(e.target.value))}>
          {STAGES.map((n) => <option key={n} value={n}>مرحله {n}</option>)}
        </select>
        {!loading && !failed && <span style={{ color: "#94a3b8", fontSize: 13 }}>{shown.length} سوال در این مرحله، {questions.length} سوال در کل</span>}
      </div>

      {loading ? (
        <p style={{ color: "#94a3b8" }}>در حال بارگذاری…</p>
      ) : failed ? (
        <p style={{ color: "#fca5a5" }}>سوال‌ها دریافت نشد. «خروج» را بزنید و دوباره وارد شوید.</p>
      ) : shown.length === 0 ? (
        <p style={{ color: "#94a3b8" }}>این مرحله هنوز سوالی ندارد.</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", background: "#1e293b", borderRadius: 10, overflow: "hidden" }}>
            <thead>
              <tr>
                <th style={th}>#</th><th style={th}>مرحله</th><th style={th}>سطح</th>
                <th style={th}>گروه پایه</th><th style={th}>سال</th><th style={th}>متن سوال</th><th style={th}>عملیات</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((q, i) => (
                <tr key={q.id}>
                  <td style={td}>{i + 1}</td>
                  <td style={td}>{q.stage}</td>
                  <td style={td}>{q.level}</td>
                  <td style={td}>{q.grade_group ?? "—"}</td>
                  <td style={td}>{q.year ?? "—"}</td>
                  <td style={{ ...td, maxWidth: 300, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{q.text_fa}</td>
                  <td style={td}>
                    <Link href={`/admin/questions/edit?id=${q.id}`} style={{ color: "#6366f1", marginLeft: 12, fontSize: 13 }}>ویرایش</Link>
                    <button onClick={() => handleDelete(q.id)} disabled={deleting === q.id}
                      style={{ color: "#ef4444", background: "none", border: "none", cursor: "pointer", fontSize: 13 }}>
                      {deleting === q.id ? "…" : "حذف"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
