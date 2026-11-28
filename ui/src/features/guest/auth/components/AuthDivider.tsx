import { Separator } from '@/components/ui/separator';
import { cn } from '@/lib/utils';

interface AuthDividerProps {
  text?: string;
  className?: string;
}

export function AuthDivider({ text = 'or continue with', className }: AuthDividerProps) {
  return (
    <div className={cn('relative my-6', className)}>
      <div className="absolute inset-0 flex items-center">
        <Separator className="w-full" />
      </div>
      <div className="relative flex justify-center text-xs uppercase">
        <span className="bg-card text-muted-foreground px-2">{text}</span>
      </div>
    </div>
  );
}
