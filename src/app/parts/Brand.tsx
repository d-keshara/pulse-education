export function Brand({ light }: { light?: boolean }) {
  return <span className={`brand${light ? ' light' : ''}`}><i />Pulse</span>;
}
