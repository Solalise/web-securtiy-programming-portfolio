export default function Loading() {
  return <section className="status-panel" role="status" aria-live="polite"><p className="eyebrow">LOADING</p><h2 className="text-2xl font-bold">기록을 불러오고 있습니다</h2><p>잠시만 기다려 주세요.</p><div aria-hidden="true" className="loading-shape" /></section>;
}
