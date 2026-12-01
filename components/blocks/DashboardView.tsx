import Link from "next/link";
import { Card } from "@/components/ui/card";
import { Chip, TypeBadge, cn } from "@/components/ui";
import { fmtKst } from "@/lib/datetime";
import type { DashboardSummary, Intent } from "@/lib/types/domain";
import { PrefillLink } from "@/components/blocks/PrefillLink";

const intentLabel: Record<Intent, string> = { policy: "규정 확인", troubleshoot: "장애 해결", both: "규정 + 해결 사례" };
const fmtHours = (h: number) => (h < 1 ? `${Math.round(h * 60)}분` : h < 48 ? `${h.toFixed(1)}시간` : `${(h / 24).toFixed(1)}일`);
const fmtAt = (iso: string) => fmtKst(iso, "M. D. HH:mm");
// 탐색 시간 표기: 60초 이상은 "1분 1초", 미만은 "13초". 초 값이 없는 응답은 분 값으로 계산한다
const fmtDur = (sec: number) => {
  const s = Math.round(sec);
  if (s < 60) return `${s}초`;
  return s % 60 === 0 ? `${s / 60}분` : `${Math.floor(s / 60)}분 ${s % 60}초`;
};
const secOf = (sec: number | undefined, min: number) => sec ?? min * 60;

function Kpi({ label, value, sub, subTone = "neutral", sample = false }: { label: string; value: React.ReactNode; sub?: string; subTone?: "neutral" | "fail" | "primary"; sample?: boolean }) {
  return (
    <Card className="min-w-0 gap-2 p-4 sm:p-6">
      <div className="flex items-center justify-between text-sm text-ink-muted">
        <span>{label}</span>
        {sample && <Chip tone="warn" className="h-5 text-xs" title="실측 전 예시값. E6 평가·실험 후 교체">예시</Chip>}
      </div>
      <div className="text-2xl font-bold tracking-tight text-ink sm:text-3xl">{value}</div>
      {sub && <Chip tone={subTone} className="h-auto w-fit max-w-full whitespace-normal py-0.5">{sub}</Chip>}
    </Card>
  );
}

// FE-012 P1-10: 검색 품질 실측 (백엔드 eval/hit_at_k.py --record 최신 행). 평가셋의 정답 조문·사례가 상위 5 안에 드는 비율
const kindLabel = { policy: "규정 질문", troubleshoot: "사례 질문" } as const;
function RetrievalCard({ r }: { r: DashboardSummary["retrieval"] }) {
  if (!r) return <Card className="flex-row items-center gap-3 p-4 text-sm text-ink-muted"><Chip>검색 정확도</Chip>측정 전입니다. 평가 실행 후 표시됩니다.</Card>;
  const pct = (x: number) => `${Math.round(x * 1000) / 10}%`;
  return (
    <Card className="gap-3 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-col gap-0.5 sm:flex-row sm:items-center sm:gap-2">
          <h3 className="shrink-0 font-bold text-ink">검색 정확도</h3>
          <span className="text-xs text-ink-muted">평가 질문 {r.n_samples}건 중 정답 근거가 상위 5개 안에 든 비율</span>
        </div>
        <span className="text-xs text-ink-muted" title={[r.embedding_model, r.dataset_version, r.mode, r.mrr != null ? `정답의 평균 순위 지표(MRR) ${r.mrr.toFixed(2)} — 1에 가까울수록 정답이 맨 위` : null].filter(Boolean).join(" · ")}>평가셋 기준 · 측정 {fmtAt(r.run_at)}</span>
      </div>
      <div className="flex flex-wrap items-end gap-x-8 gap-y-3">
        <div><div className="text-3xl font-bold tracking-tight text-ink">{pct(r.hit_at_5)}</div><div className="text-xs text-ink-muted">전체</div></div>
        {(["policy", "troubleshoot"] as const).map((k) => {
          const b = r.by_kind?.[k];
          return b ? <div key={k}><div className="text-xl font-semibold text-ink">{b.hit}<span className="text-sm text-ink-muted"> / {b.n}</span></div><div className="text-xs text-ink-muted">{kindLabel[k]}</div></div> : null;
        })}
      </div>
    </Card>
  );
}

// B-51: 유형별 탐색 시간 before/after 막대 (CSS). 축은 공통 최대값 기준.
function CompareBars({ rows }: { rows: NonNullable<DashboardSummary["search_time"]>["by_intent"] }) {
  const max = Math.max(...rows.flatMap((r) => [secOf(r.before_sec, r.before_min), secOf(r.after_sec, r.after_min)]), 1);
  const w = (v: number) => `${Math.max(2, (v / max) * 100)}%`;
  return (
    <div className="flex flex-col gap-5">
      {rows.map((r) => (
        <div key={r.intent} className="grid grid-cols-[4.5rem_1fr] items-center gap-4">
          <div className="text-sm text-ink">{intentLabel[r.intent]}</div>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center gap-2">
              <div className="h-3 rounded-full bg-ref-bg" style={{ width: w(secOf(r.before_sec, r.before_min)) }} />
              <span className="shrink-0 whitespace-nowrap text-xs text-ink-muted">{fmtDur(secOf(r.before_sec, r.before_min))}</span>
            </div>
            <div className="flex items-center gap-2">
              <div className="h-3 rounded-full bg-primary-700" style={{ width: w(secOf(r.after_sec, r.after_min)) }} />
              <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-ink">{fmtDur(secOf(r.after_sec, r.after_min))}</span>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

// 묶음 제목 — 누구에게 보이는 묶음인지 한 줄로 적는다 (FE-021)
function Section({ title, hint, tag, children }: { title: string; hint: string; tag?: string; children: React.ReactNode }) {
  return (
    <section className="flex flex-col gap-3 sm:gap-4">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-bold text-ink">{title}</h2>
        {tag && <Chip className="h-5 text-xs">{tag}</Chip>}
        <p className="text-xs text-ink-muted">{hint}</p>
      </div>
      {children}
    </section>
  );
}

// FE-021: 세 묶음 — ① 성능 지표(전원) ② 내 활동(전원) ③ 부서 운영(관리자만).
// ops = 이 부서의 관리 권한(accessOf.wsAdmin). listAll = 서버가 "답을 못 한 질문"을 부서 전체로 주는 경우(부서 역할 admin) — 아니면 본인 것만 온다
// caseEnabled = 해결 사례를 쓰는 부서. 끈 부서에서는 타임라인 · 등록이 닫혀 있으므로 사례 관련 카드와 링크를 숨긴다
// revision = 규정 개정 영향 카드(있을 때만, 페이지가 만들어 넘긴다). failed = AI 정리에 실패한 기록(관리자 · 실패가 있을 때만)
export function DashboardView({ wsId, data, ops, listAll, caseEnabled, revision, failed = [] }: { wsId: number; data: DashboardSummary; ops: boolean; listAll: boolean; caseEnabled: boolean; revision?: React.ReactNode; failed?: { id: number; title: string }[] }) {
  const { search_time: st, eval: ev, logs, queries, no_evidence: noEv, resolve_time: rt, reused } = data;
  // 탐색 시간은 측정 전 null 로 온다 → "—"
  const hasSt = !!st && st.before_min != null && st.after_min != null;
  const reduce = hasSt ? (st.reduction_pct ?? Math.round((1 - st.after_min / st.before_min) * 100)) : null;
  const fmt = (v: number | null) => (v == null ? "—" : v.toFixed(2));
  const fbTotal = data.feedback.up + data.feedback.down;
  const unanswered = (title: string, hint: string, empty: string) => (
    <Card className="gap-3 p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h3 className="font-bold text-ink">{title}</h3>
        <span className="text-xs text-ink-muted">{hint}</span>
      </div>
      {noEv.recent.length === 0 ? <p className="text-sm text-ink-muted">{empty}</p> : (
        <ul className="divide-y divide-border">
          {noEv.recent.map((q) => (
            <li key={q.session_id} className="flex items-center gap-3 py-2 text-sm">
              <span className="w-20 shrink-0 text-xs tabular-nums text-ink-muted">{fmtAt(q.created_at)}</span>
              <span className="min-w-0 flex-1 truncate text-ink" title={q.query}>{q.query}</span>
              <Chip className="h-5 shrink-0 text-xs">{intentLabel[q.intent]}</Chip>
              {caseEnabled && <PrefillLink href={`/w/${wsId}/logs/new`} title={q.query} className="shrink-0 text-xs font-medium text-primary-700 hover:underline">로그 등록</PrefillLink>}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
  return (
    <main className="flex flex-col gap-8 p-3 sm:gap-10 md:p-6 xl:p-8">
      {/* ① 성능 지표 — 평가셋 · 실험으로 따로 잰 값(eval_runs)과 실사용 응답 시간 */}
      <Section title="성능 지표" hint={`평가셋과 비교 실험으로 따로 측정한 값입니다${ev.run_at ? ` · 답변 품질 측정 ${fmtAt(ev.run_at)}` : ""}`}>
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <Kpi label="평균 정보 탐색 시간" value={hasSt ? <>{fmtDur(secOf(st.before_sec, st.before_min))}<span className="mx-1 text-ink-muted">→</span>{fmtDur(secOf(st.after_sec, st.after_min))}</> : "—"} sub={reduce === null ? "측정 전" : `기존 검색 대비 -${reduce}%`} subTone="primary" sample={data.is_sample} />
          <Kpi label="근거 충실도 (Faithfulness)" value={fmt(ev.faithfulness)} sub="근거로 뒷받침되는 문장의 비율 · 최고 1.00" sample={data.is_sample} />
          <Kpi label="질문 적합도 (Answer Relevance)" value={fmt(ev.answer_relevance)} sub="질문에 맞는 답인지 · 높을수록 좋음" sample={data.is_sample} />
          <Kpi label="첫 응답 시간" value={data.latency_ms.first_token ? `${(data.latency_ms.first_token / 1000).toFixed(1)}초` : "—"} sub={data.latency_ms.first_token ? "답이 나오기 시작할 때까지 · 최근 30일 중간값" : "측정 전"} />
        </div>
        <RetrievalCard r={data.retrieval} />
        <Card className="p-6">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-ink">질의 유형별 정보 탐색 시간 비교</h3>
            <div className="flex items-center gap-4 text-xs text-ink-muted">
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-ref-bg" /> 기존 검색</span>
              <span className="flex items-center gap-1.5"><span className="size-2.5 rounded-sm bg-primary-700" /> AI Assistant</span>
            </div>
          </div>
          {hasSt && st.by_intent?.length ? <CompareBars rows={st.by_intent} /> : <p className="text-sm text-ink-muted">측정 전입니다. 탐색 시간 실험 후 표시됩니다.</p>}
          {data.is_sample && <p className="mt-6 text-xs text-ink-muted">※ 예시 데이터입니다. 측정 방법: 4명이 같은 과제 10건을 기존 검색과 AI Assistant로 각각 수행해 과제 시작~정답 확인 시간을 비교(팀 내부 파일럿). 실측 후 교체됩니다.</p>}
        </Card>
      </Section>

      {/* ② 내 활동 — 질문하고 기록을 남기는 사람이 다음에 할 일 */}
      <Section title="내 활동" hint="내 질문과 부서 기록 가운데 지금 볼 것입니다">
        {revision}
        <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
          {!listAll && unanswered("내가 답을 못 받은 질문", caseEnabled ? "최근 5건 · 해결하면 기록으로 남겨 주세요" : "최근 5건", "답을 못 받은 질문이 없습니다. 내 질문에는 모두 근거가 있었습니다.")}
          {caseEnabled && (
            <Card className="gap-3 p-6">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <h3 className="font-bold text-ink">답변에 많이 쓰인 기록</h3>
                <span className="text-xs text-ink-muted">인용 횟수 상위 5건 · 전체 기간</span>
              </div>
              {reused.length === 0 ? <p className="text-sm text-ink-muted">아직 인용된 기록이 없습니다. 질문이 쌓이면 여기에 나타납니다.</p> : (
                <ol className="divide-y divide-border">
                  {reused.map((r, i) => (
                    <li key={r.node_id} className="flex items-center gap-3 py-2 text-sm">
                      <span className="w-5 shrink-0 text-center text-xs font-bold text-primary-700">{i + 1}</span>
                      <TypeBadge type={r.type} />
                      <Link href={`/w/${wsId}/timeline?entry=${r.node_id}`} className="min-w-0 flex-1 truncate text-ink hover:underline">{r.title}</Link>
                      <span className="shrink-0 text-xs text-ink-muted">{r.author_name}</span>
                      <Chip tone="primary" className="h-5 shrink-0 text-xs">{r.count}회</Chip>
                    </li>
                  ))}
                </ol>
              )}
            </Card>
          )}
          {caseEnabled && (
            <Card className="gap-4 p-6">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <h3 className="font-bold text-ink">장애 건 현황</h3>
                <span className="text-xs text-ink-muted">누르면 타임라인에서 봅니다</span>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Link href={`/w/${wsId}/timeline`} className="rounded-xl bg-warn-bg/60 p-4 hover:bg-warn-bg">
                  <div className="text-xs text-warn">진행 중</div>
                  <div className="text-2xl font-bold text-ink">{logs.open_roots}건</div>
                </Link>
                <Link href={`/w/${wsId}/timeline?resolved=1`} className="rounded-xl bg-success-bg/60 p-4 hover:bg-success-bg">
                  <div className="text-xs text-success">완료</div>
                  <div className="text-2xl font-bold text-ink">{logs.resolved_roots}건</div>
                </Link>
              </div>
            </Card>
          )}
        </div>
      </Section>

      {/* ③ 부서 운영 — 관리자만. 쓰이고 있는지, 무엇을 채워야 하는지 */}
      {ops && (
        <Section title="부서 운영" tag="관리자에게만 보입니다" hint="이 부서에서 얼마나 쓰이고, 어디가 비어 있는지입니다">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="gap-2 p-6">
              <div className="text-sm text-ink-muted">이번 주 질문</div>
              <div className="text-3xl font-bold tracking-tight text-ink">{queries.week}건<span className="ml-2 text-sm font-normal text-ink-muted">누적 {queries.total}</span></div>
              <div className="mt-1 flex flex-wrap items-center gap-1.5">
                <span className="text-xs text-ink-muted">누적 유형</span>
                {queries.by_intent.map((b) => <Chip key={b.intent} tone={b.count ? "primary" : "neutral"} className="h-5 text-xs">{intentLabel[b.intent]} {b.count}</Chip>)}
              </div>
            </Card>
            <Card className="gap-2 p-6">
              <div className="flex items-center justify-between text-sm text-ink-muted"><span>근거 없이 끝난 질문</span><span className="text-xs">전체 기간</span></div>
              <div className={cn("text-3xl font-bold tracking-tight", noEv.rate && noEv.rate >= 30 ? "text-fail" : "text-ink")}>{noEv.rate === null ? "—" : `${noEv.rate}%`}</div>
              <Chip tone={noEv.rate && noEv.rate >= 30 ? "fail" : "neutral"} className="h-auto w-fit max-w-full whitespace-normal py-0.5" title="찾은 규정·해결 사례가 하나도 없어 답을 못 한 비율">지식의 빈 곳 — 높으면 규정·기록을 채울 때</Chip>
            </Card>
            <Card className="gap-2 p-6">
              <div className="flex items-center justify-between text-sm text-ink-muted"><span>답변 만족</span><span className="text-xs">전체 기간</span></div>
              <div className="text-3xl font-bold tracking-tight text-ink">{fbTotal ? `${Math.round((data.feedback.up / fbTotal) * 100)}%` : "—"}{fbTotal > 0 && <span className="ml-2 text-sm font-normal text-ink-muted">평가 {fbTotal}건</span>}</div>
              <Chip tone={fbTotal > 0 && fbTotal < 5 ? "warn" : "neutral"} className="w-fit">{fbTotal === 0 ? "아직 평가가 없습니다" : fbTotal < 5 ? "평가가 적어 참고만" : `도움이 됐어요 ${data.feedback.up} · 부족했어요 ${data.feedback.down}`}</Chip>
            </Card>
          </div>
          {caseEnabled && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <Card className="gap-2 p-6">
                <div className="flex items-center justify-between text-sm text-ink-muted"><span>평균 해결 소요</span><span className="text-xs">완료 {rt.sample}건 중앙값</span></div>
                <div className="text-3xl font-bold tracking-tight text-ink">{rt.median_hours === null ? "—" : fmtHours(rt.median_hours)}</div>
                <Chip className="w-fit" title="장애 건 첫 기록 시각 → 완료 처리 시각. 한꺼번에 옮겨 넣은 과거 기록도 포함됩니다">첫 기록 → 완료</Chip>
              </Card>
              <Card className="gap-2 p-6">
                <div className="text-sm text-ink-muted">등록된 업무 로그</div>
                <div className="text-3xl font-bold tracking-tight text-ink">{logs.total}건</div>
                <Chip tone="primary" className="w-fit">이번 주 +{logs.week}</Chip>
              </Card>
              <Card className="gap-2 p-6">
                <div className="text-sm text-ink-muted">AI 정리 실패</div>
                <div className={cn("text-3xl font-bold tracking-tight", logs.refine_failed ? "text-fail" : "text-ink")}>{logs.refine_failed}건</div>
                {logs.refine_failed === 0 ? <Chip className="w-fit">모든 기록이 정리됐습니다</Chip> : failed.length === 0 ? <Chip className="h-auto w-fit max-w-full whitespace-normal py-0.5">해당 기록을 열어 [다시 정리]를 눌러 주세요</Chip> : (
                  <ul className="flex flex-col gap-1 text-sm">
                    {failed.slice(0, 5).map((f) => <li key={f.id} className="truncate"><Link href={`/w/${wsId}/timeline?entry=${f.id}`} className="text-primary-700 hover:underline" title="열어서 [다시 정리]를 누릅니다">{f.title}</Link></li>)}
                    {failed.length > 5 && <li className="text-xs text-ink-muted">그 밖에 {failed.length - 5}건</li>}
                  </ul>
                )}
              </Card>
            </div>
          )}
          {listAll && unanswered("부서에서 답을 못 한 질문", caseEnabled ? "최근 5건 · 다음에 채울 것" : "최근 5건", noEv.rate ? "최근에 근거 없이 끝난 질문이 없습니다." : "아직 없습니다. 모든 질문에 근거가 있었습니다.")}
        </Section>
      )}
    </main>
  );
}
