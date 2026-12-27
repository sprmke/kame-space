/** OpenAI brand mark (hexagonal knot, simplified). */
export function OpenAiMark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <rect width="24" height="24" rx="6" fill="#10A37F" />
      <path
        fill="none"
        stroke="#fff"
        strokeWidth="1.6"
        strokeLinejoin="round"
        d="M12 4.8 17.6 8v6.4L12 17.6 6.4 14.4V8L12 4.8Zm0 0v5.6m5.6-2.4-4.8 2.8m4.8 6.4-4.8-2.8M12 19.2v-5.6m-5.6 2.4 4.8-2.8M6.4 8l4.8 2.8"
      />
    </svg>
  );
}
