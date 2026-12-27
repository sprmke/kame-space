import { CreditCard, Landmark } from 'lucide-react';
import { toast } from 'sonner';

/**
 * Online payment (PayMongo) is shown but not selectable while it is switched off, so payers
 * know it is coming; bank transfer is the one live option.
 */
export function PaymentMethodChooser() {
  return (
    <div role="radiogroup" aria-label="Payment method" className="grid gap-2 sm:grid-cols-2">
      <button
        type="button"
        role="radio"
        aria-checked={false}
        aria-disabled
        onClick={() => toast.message('Online payment is coming soon. Use a bank transfer for now.')}
        className="border-border/70 text-muted-foreground flex min-h-[56px] items-center gap-3 rounded-xl border border-dashed px-3 text-left opacity-70"
      >
        <CreditCard className="size-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-medium">Pay online</span>
          <span className="block text-xs">Card, GCash, Maya</span>
        </span>
        <span className="bg-muted text-muted-foreground shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium">
          Coming soon
        </span>
      </button>
      <div
        role="radio"
        aria-checked
        tabIndex={0}
        className="border-primary bg-primary/5 flex min-h-[56px] items-center gap-3 rounded-xl border px-3"
      >
        <Landmark className="text-primary size-5 shrink-0" aria-hidden />
        <span className="min-w-0 flex-1">
          <span className="text-foreground block text-sm font-medium">Bank transfer</span>
          <span className="text-muted-foreground block text-xs">
            GCash, Maya or bank, then upload the receipt
          </span>
        </span>
      </div>
    </div>
  );
}
