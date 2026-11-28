"use client";
import { useEffect, useState } from "react";
import { PREFILL_KEY } from "@/components/blocks/PrefillLink";
import { Check, ChevronDown, GitBranch } from "lucide-react";
import { ResponsiveSheet } from "@/components/ui/ResponsiveSheet";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Field, TypeBadge, typeLabel, cn } from "@/components/ui";
import { ChainBlock } from "@/components/blocks/ChainBlock";
import { ParentPicker, ROOT } from "@/components/blocks/ParentPicker";
import { fetchChain, postLog } from "@/lib/api/client";
import { PolicyRefsInput, refReady, toInput, type RefDraft } from "@/components/blocks/PolicyRefsInput";
import type { Chain, LogNode, LogType } from "@/lib/types/domain";

// 유형별 입력 안내 — 거친 메모라도 정제 LLM이 뽑을 재료가 들어오게 유도
const guide: Record<LogType, { title: string; body: string }> = {
  fail: { title: "예: VPN 접속 시 E-403 반복 발생", body: "언제·어디서·어떤 에러가 났는지. 에러 코드가 있으면 그대로 적어 주세요." },
  success: { title: "예: 갱신 주기 30분 조정으로 E-403 해소", body: "무엇을 바꿨고 결과가 어땠는지. 재발 여부가 있으면 함께." },
  ref: { title: "예: 게이트웨이 인증 로그 확인 방법", body: "절차·명령어·링크 등 다음 사람이 그대로 따라 할 수 있는 내용." },
};

// 유형 버튼: 유형 색(성공 파랑 / 실패 빨강 / 참고 회색)은 앞의 점에만 둔다. 고른 버튼은 테두리와 체크로 표시해 화면의 색 수를 줄인다.
const typeDot: Record<LogType, string> = { success: "bg-success", fail: "bg-fail", ref: "bg-ref" };

export function LogForm({ wsId, candidates, onCreated, initialParent, initialPreview }: { wsId: number; candidates: LogNode[]; onCreated?: (n: LogNode) => void; initialParent?: string; initialPreview?: Chain | null }) {
  const [type, setType] = useState<LogType>("fail");
  const [bodyLen, setBodyLen] = useState(0); // 본문 글자 수 표시(서버 상한 5,000)
  const [parent, setParent] = useState<string>(initialParent && candidates.some((c) => String(c.id) === initialParent) ? initialParent : ROOT);
  const [title, setTitle] = useState("");
  // 대시보드 "답을 못 한 질문 → 로그 등록"이 건넨 글을 제목 칸에 한 번 채운다(PrefillLink). 읽으면 지운다
  useEffect(() => {
    let v: string | null = null;
    try { v = sessionStorage.getItem(PREFILL_KEY); if (v) sessionStorage.removeItem(PREFILL_KEY); } catch { v = null; }
    if (v) Promise.resolve(v).then(setTitle);
  }, []);
  const [resolveRoot, setResolveRoot] = useState(false);
  const [preview, setPreview] = useState<Chain | null>(initialPreview ?? null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [more, setMore] = useState(false);
  const [flowOpen, setFlowOpen] = useState(false); // 폰: 이어 붙일 흐름은 창으로(UX-005 §3-2) — 폼 가운데 체인이 끼어들지 않게 // "더 남기기"(근거 조문) 펼침 — 넣은 조문이 있으면 늘 펼침
  const [refs, setRefs] = useState<RefDraft[]>([]); // 근거 조문(요청 J). 덜 채운 줄이 있으면 등록을 막는다
  const refsIncomplete = refs.some((x) => !refReady(x));

  // 등록 → 화면에 머물고 우측 정제 패널이 진행 상황을 보여준다. 폼은 초기화.
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget; // await 이후 currentTarget은 null이 되므로 먼저 보관
    const fd = new FormData(form);
    setBusy(true);
    setError(null);
    try {
      const node = await postLog(wsId, {
        type,
        title: String(fd.get("title") ?? "").trim(),
        body: String(fd.get("body") ?? "").trim(),
        parent_id: parent === ROOT ? null : Number(parent),
        resolve_root: resolveRoot,
        edge_reason: parent !== ROOT ? String(fd.get("edge_reason") ?? "").trim() || undefined : undefined, // 상위에 이어 붙인 이유(선택, 300자 — 백엔드 #31). 흐름 카드의 ↳ 와 보고서 원인 칸의 "연결 이유"에 쓰인다
        problem_title: parent === ROOT && type === "success" ? String(fd.get("problem_title") ?? "").trim() : undefined,
        // 원인 표시: 상위가 있는 실패 기록일 때만(아니면 서버 400 CATEGORY_INVALID). 한 번에 등록(해결부터)은 원인 한 줄로 장애 건 → 원인 → 해결 세 기록을 만든다(백엔드 #33)
        ...(type === "fail" && parent !== ROOT && fd.get("is_cause") ? { category: "cause" as const } : {}),
        ...(type === "success" && parent === ROOT && String(fd.get("cause_title") ?? "").trim() ? { cause_title: String(fd.get("cause_title")).trim() } : {}),
        ...(refs.length ? { policy_refs: refs.map(toInput) } : {}),
      });
      onCreated?.(node);
      form.reset();
      setTitle("");
      setType("fail");
      setParent(ROOT);
      setPreview(null);
      setResolveRoot(false);
      setBodyLen(0);
      setRefs([]);
      setBusy(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "등록 실패");
      setBusy(false);
    }
  };

  // 상위 로그 선택 → 그 체인을 미리 보여줘 잘못된 연결을 줄인다. 선택 핸들러에서 로드(effect 내 setState 금지 규칙).
  const choose = (value: string) => {
    setParent(value);
    if (value === ROOT) {
      setPreview(null);
      return;
    }
    fetchChain(wsId, Number(value), { summarize: false }).then((c) => setPreview(c)); // 미리보기는 요약을 그리지 않는다
  };

  const parentNode = candidates.find((c) => String(c.id) === parent);

  return (
    <form className="flex flex-col gap-5" onSubmit={submit}>
      {/* 순서(#102, UX-004 U3): 어디에 → 유형 → 제목·내용 → 더 남기기(선택) → 고정 등록 바 */}
      <Field label="어디에 이어서 적나요?" hint={initialParent ? undefined : "새 문제면 '새 장애 건 시작', 이미 있는 문제면 그 장애 건을 고르세요."}>
        <ParentPicker candidates={candidates} value={parent} onChange={choose} titleHint={title} chain={preview} />
      </Field>

      {preview && parentNode && (
        <div className="rounded-xl bg-primary-50 p-3 sm:p-4">
          <div className="mb-2 flex items-center gap-2 text-xs text-ink-muted">
            <TypeBadge type={parentNode.type} />
            <span>이 흐름에 이어집니다 — 새 로그는 <b className="text-ink">{parentNode.title}</b> 다음에 들어갑니다</span>
          </div>
          <div className="max-lg:hidden"><ChainBlock chain={preview} compact selectedId={parentNode.id} /></div>
          <Button type="button" variant="outline" size="xs" className="lg:hidden" onClick={() => setFlowOpen(true)}><GitBranch className="size-3" /> 흐름 보기 ({preview.nodes.length}건)</Button>
          <ResponsiveSheet open={flowOpen} onClose={() => setFlowOpen(false)} title="이어 붙일 흐름" description={`새 로그는 "${parentNode.title}" 다음에 들어갑니다`}>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain"><ChainBlock chain={preview} compact selectedId={parentNode.id} /></div>
          </ResponsiveSheet>
        </div>
      )}

      <Field label="로그 유형 (원클릭 태깅)">
        <div role="radiogroup" className="grid grid-cols-3 gap-2">
          {(["success", "fail", "ref"] as LogType[]).map((t) => (
            <button
              key={t}
              type="button"
              role="radio"
              aria-checked={t === type}
              onClick={() => setType(t)}
              className={cn(
                "cursor-pointer flex h-12 items-center justify-center gap-2 rounded-lg text-sm text-ink transition-colors",
                t === type ? "border-2 border-primary-700 bg-primary-50 font-bold" : "border border-border bg-card font-medium hover:bg-primary-50",
              )}
            >
              <span className={cn("size-2 rounded-full", typeDot[t])} />
              {typeLabel[t]}
              {t === type && <Check className="size-3.5 text-primary-700" />}
            </button>
          ))}
        </div>
        <input type="hidden" name="type" value={type} />
        <p className="mt-2 text-xs text-ink-muted">
          <b className="text-success">성공</b> 해결했다 · <b className="text-fail">실패</b> 문제나 원인을 발견했다 · <b className="text-ref">참고</b> 절차·자료를 남긴다
        </p>
      </Field>

      {type === "success" && parent === ROOT && (
        <Field label="어떤 문제였나요?" htmlFor="log-problem" hint="장애 건은 문제(실패)로 시작합니다. 한 줄만 적으면 그 아래에 이 해결 기록이 들어가고 바로 완료 처리됩니다.">
          <Input id="log-problem" name="problem_title" maxLength={200} className="h-11" placeholder="예: 이미지 업로드 시 413 오류" required />
        </Field>
      )}
      {type === "success" && parent === ROOT && (
        <Field label="원인 (선택)" htmlFor="log-cause" hint="적으면 문제 → 원인 → 이 해결 순서로 세 기록이 만들어지고, 보고서의 원인 칸에 실립니다.">
          <Input id="log-cause" name="cause_title" maxLength={200} className="h-11" placeholder="예: 프록시의 본문 크기 제한이 1MB" />
        </Field>
      )}
      <Field label="제목" htmlFor="log-title">
        <Input id="log-title" name="title" maxLength={200} className="h-11" placeholder={guide[type].title} required value={title} onChange={(e) => setTitle(e.target.value)} />
      </Field>
      <Field label="내용" htmlFor="log-body">
        <Textarea id="log-body" name="body" maxLength={5000} className="min-h-[7.5rem]" placeholder={guide[type].body} required onChange={(e) => setBodyLen(e.target.value.length)} />
        <p className={cn("mt-1 text-right text-xs tabular-nums", bodyLen >= 4500 ? "text-warn" : "text-ink-muted")}>{bodyLen.toLocaleString("en-US")} / 5,000</p>
      </Field>

      {type === "fail" && parent !== ROOT && (
        <label className="flex items-start gap-3 rounded-lg border border-fail-bg bg-fail-bg/40 p-3 text-sm">
          <input type="checkbox" name="is_cause" className="mt-0.5 size-4" />
          <span>
            <span className="font-semibold text-fail">이 기록은 장애의 원인입니다</span>
            <span className="mt-0.5 block text-xs text-ink-muted">흐름에 원인 배지가 붙고 보고서의 원인 칸에 실립니다. 부수적으로 드러난 문제면 체크하지 않습니다. 등록 뒤 타임라인에서 바꿀 수 있습니다.</span>
          </span>
        </label>
      )}
      {parent !== ROOT && (
        <Field label="왜 이 기록에 이어 붙이나요? (선택)" htmlFor="log-edge-reason">
          <Input id="log-edge-reason" name="edge_reason" maxLength={300} className="h-11" placeholder={type === "fail" ? "예: 같은 오류가 이 설정을 바꾼 뒤부터 났다" : type === "success" ? "예: 이 원인을 없애는 조치" : "예: 이 조치에 쓴 절차 문서"} />
        </Field>
      )}

      {type === "success" && parent !== ROOT && (
        <label className="flex items-start gap-3 rounded-lg border border-success-bg bg-success-bg/40 p-3 text-sm">
          <input type="checkbox" name="resolve_root" checked={resolveRoot} onChange={(e) => setResolveRoot(e.target.checked)} className="mt-0.5 size-4 accent-[var(--color-success)]" />
          <span>
            <span className="font-semibold text-success">이 성공으로 장애 건을 완료 처리</span>
            <span className="mt-0.5 block text-xs text-ink-muted">장애 건에 완료 표시가 붙습니다. 타임라인에서 언제든 되돌릴 수 있습니다.</span>
          </span>
        </label>
      )}

      <div className="rounded-lg border border-border">
        <button type="button" onClick={() => setMore((m) => !m)} aria-expanded={more || refs.length > 0} className="flex w-full items-center justify-between px-3 py-3 text-left text-sm font-semibold text-ink pointer-coarse:min-h-11">
          <span>더 남기기 <span className="font-normal text-ink-muted">(선택 · 근거 조문{refs.length ? ` ${refs.length}건` : ""})</span></span>
          <ChevronDown className={cn("size-4 text-ink-muted transition-transform", (more || refs.length > 0) && "rotate-180")} />
        </button>
        {(more || refs.length > 0) && <div className="border-t border-border p-3">
          <Field label="근거 조문 (선택)" hint="이 조치가 사내 규정을 따랐는지, 예외였는지, 기준이 없었는지 남기면 AI 답변이 규정과 사례를 함께 인용합니다.">
            <PolicyRefsInput wsId={wsId} value={refs} onChange={setRefs} />
          </Field>
        </div>}
      </div>

      {/* 등록 바: 휴대폰은 하단 탭 바 바로 위에 붙어 있다(D-006) */}
      <div className="sticky bottom-[calc(4rem+env(safe-area-inset-bottom))] z-20 -mx-4 flex gap-3 border-t border-border bg-card px-4 py-3 sm:-mx-6 sm:px-6 lg:bottom-0">
        <Button type="reset" variant="outline" size="lg" className="h-11 flex-1" onClick={() => { setType("fail"); setTitle(""); setParent(ROOT); setPreview(null); setResolveRoot(false); setRefs([]); }}>
          초기화
        </Button>
        <Button type="submit" size="lg" className="h-11 flex-[2]" disabled={busy || refsIncomplete} title={refsIncomplete ? "근거 조문 줄을 다 채우거나 빼 주세요" : undefined}>{busy ? "등록 중…" : "등록하고 AI 정리"}</Button>
      </div>
      {error && <p className="text-sm text-fail">{error}</p>}
    </form>
  );
}
