"use client";
import Link from "next/link";

// 다른 화면의 글(예: 답을 못 한 질문)을 등록 화면 제목 칸으로 넘긴다.
// 질문 글에 개인 정보가 섞일 수 있어 주소(쿼리)에 싣지 않고 이 탭의 sessionStorage 로 한 번만 건넨다 — 받는 쪽(LogForm)이 읽고 지운다
export const PREFILL_KEY = "oom:prefill-title";
export function PrefillLink({ href, title, className, children }: { href: string; title: string; className?: string; children: React.ReactNode }) {
  return (
    <Link href={href} className={className} onClick={() => { try { sessionStorage.setItem(PREFILL_KEY, title.slice(0, 200)); } catch { /* 저장이 막힌 브라우저면 빈 칸으로 연다 */ } }}>
      {children}
    </Link>
  );
}
