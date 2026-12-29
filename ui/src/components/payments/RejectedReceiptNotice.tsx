export function RejectedReceiptNotice({ reason }: { reason: string | null }) {
  return (
    <div className="border-destructive/30 bg-destructive/5 space-y-1 rounded-xl border p-3 text-sm">
      <p className="text-foreground font-medium">Your last receipt was not accepted</p>
      {reason ? <p className="text-muted-foreground">{reason}</p> : null}
    </div>
  );
}
