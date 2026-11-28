import { Suspense } from "react";
import { Header } from "@/components/shell/Header";
import { Chip } from "@/components/ui";
import { DashboardView } from "@/components/blocks/DashboardView";
import { getDashboardSummary, getLogs, getRevisionImpact } from "@/lib/api";
import { RevisionImpactCard } from "@/components/blocks/RevisionImpactCard";
import { resolveWs } from "@/lib/ws";
import { getCurrentUser } from "@/lib/api/session";
import { accessOf } from "@/lib/access";

async function Content({ params }: { params: Promise<{ wsId: string }> }) {
  const [ws, me] = await Promise.all([resolveWs(params), getCurrentUser()]);
  // 부서 운영 묶음 = 이 부서의 관리 권한. "답을 못 한 질문"은 서버가 부서 역할 admin 에게만 부서 전체를 준다(그 밖에는 본인 것)
  const ops = accessOf(me, ws.id).wsAdmin;
  const listAll = me.workspaces.find((w) => w.id === ws.id)?.role === "admin";
  const [data, impact] = await Promise.all([getDashboardSummary(ws.id), ws.policy_enabled ? getRevisionImpact(ws.id) : Promise.resolve(null)]);
  // AI 정리 실패는 숫자만으로는 조치할 수 없다 — 관리자에게, 실패가 있을 때만 어떤 기록인지 목록을 붙인다(로그 목록에서 걸러 낸다)
  const failed = ops && ws.case_enabled && data.logs.refine_failed > 0
    ? (await getLogs(ws.id)).items.filter((n) => n.refine_status === "failed").map((n) => ({ id: n.id, title: n.title })) : [];
  return (
    <>
      <Header title="성과 대시보드" subtitle="성능 지표와 내 활동, 부서 운영 현황을 확인합니다" ws={ws} right={ws.case_enabled ? <Chip>이번 주 등록 {data.logs.week}건</Chip> : undefined} />
      <DashboardView wsId={ws.id} data={data} ops={ops} listAll={listAll} caseEnabled={ws.case_enabled} failed={failed}
        revision={impact && impact.cases > 0 ? <RevisionImpactCard wsId={ws.id} impact={impact} /> : undefined} />
    </>
  );
}

// 집계가 요청 시점 값(connection)이므로 Suspense
export default function DashboardPage(props: { params: Promise<{ wsId: string }> }) {
  return (
    <Suspense fallback={<div className="p-8 text-sm text-ink-muted">집계 중…</div>}>
      <Content {...props} />
    </Suspense>
  );
}
