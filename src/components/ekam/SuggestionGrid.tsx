import { Lightbulb, Code2, ImageIcon, Compass } from "lucide-react";

const suggestions = [
  { icon: Lightbulb, title: "Explain a concept", prompt: "Explain quantum entanglement like I'm five." },
  { icon: Code2, title: "Write some code", prompt: "Write a Python function that returns the nth Fibonacci number." },
  { icon: ImageIcon, title: "Generate an image", prompt: "Generate an image of a cozy reading nook at sunset, watercolor style." },
  { icon: Compass, title: "Plan a trip", prompt: "Plan a 3-day itinerary for Tokyo focused on food and culture." },
];

export function SuggestionGrid({ onPick }: { onPick: (prompt: string) => void }) {
  return (
    <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
      {suggestions.map((s) => (
        <button
          key={s.title}
          onClick={() => onPick(s.prompt)}
          className="group flex items-start gap-3 rounded-2xl border border-border bg-card p-4 text-left transition-colors hover:bg-accent"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-secondary group-hover:bg-background">
            <s.icon className="h-4 w-4 text-foreground" />
          </div>
          <div>
            <div className="text-sm font-medium text-foreground">{s.title}</div>
            <div className="mt-0.5 text-xs text-muted-foreground line-clamp-2">{s.prompt}</div>
          </div>
        </button>
      ))}
    </div>
  );
}
