import './PageSkeleton.css';
export default function PageSkeleton({label = "Загрузка…", kind = "list"}: {label?: string; kind?: "list" | "detail"}) {
 return <main className="soft-page-placeholder" data-kind={kind} role="status" aria-busy="true" aria-label={label}>
  <span className="soft-motion-label">{label}</span><div aria-hidden="true"><span className="soft-placeholder-fill soft-placeholder-title"/><div className="soft-placeholder-grid">{Array.from({length:kind === "list" ? 6 : 1},(_,i)=><div className="soft-placeholder-card" key={i}><span className="soft-placeholder-fill soft-placeholder-cover"/><span className="soft-placeholder-fill soft-placeholder-line"/><span className="soft-placeholder-fill soft-placeholder-line short"/><span className="soft-placeholder-fill soft-placeholder-line"/></div>)}</div></div>
 </main>;
}
