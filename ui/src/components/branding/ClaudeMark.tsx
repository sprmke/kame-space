/** Claude (Anthropic) brand mark. */
export function ClaudeMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <rect width="24" height="24" rx="6" fill="#D97757" />
      <path
        fill="#fff"
        d="M12 4.5 13.3 10.7 19.5 12 13.3 13.3 12 19.5 10.7 13.3 4.5 12 10.7 10.7 12 4.5Z"
      />
    </svg>
  );
}
