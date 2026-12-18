export function Leaf({ className = 'size-6' }: { className?: string }) {
  return (
    <svg aria-hidden className={className} fill="none" viewBox="0 0 24 24">
      <path d="M4 20C4 10.5 10 4 20 4c0 10-6.5 16-16 16Z" fill="currentColor" opacity=".9" />
      <path d="M4 20 14 10" stroke="#C9A66B" strokeLinecap="round" strokeWidth="1.6" />
    </svg>
  );
}
