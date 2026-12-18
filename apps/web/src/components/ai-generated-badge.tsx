import { Sparkles } from "lucide-react";
import { Badge } from "@/components/ui/form";

export function AiGeneratedBadge({ className }: { className?: string }) {
  return (
    <Badge tone="violet" className={className}>
      <Sparkles className="size-3" aria-hidden /> AI-generated
    </Badge>
  );
}
