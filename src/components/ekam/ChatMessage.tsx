import ReactMarkdown from "react-markdown";
import { Sparkles, User } from "lucide-react";
import { cn } from "@/lib/utils";

export type ChatMsg = {
  role: "user" | "assistant";
  content: string;
  imageUrl?: string;
  kind?: "text" | "image";
};

export function ChatMessage({ message, streaming }: { message: ChatMsg; streaming?: boolean }) {
  const isUser = message.role === "user";
  return (
    <div className={cn("flex gap-3 sm:gap-4 w-full", isUser ? "justify-end" : "justify-start")}>
      {!isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-brand shadow-glow">
          <Sparkles className="h-4 w-4 text-primary-foreground" />
        </div>
      )}
      <div
        className={cn(
          "max-w-[85%] rounded-2xl px-4 py-3",
          isUser
            ? "bg-secondary text-secondary-foreground rounded-br-sm"
            : "bg-card text-card-foreground border border-border rounded-bl-sm",
        )}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.content}</p>
        ) : (
          <div className="markdown-body">
            {message.imageUrl && (
              <img
                src={message.imageUrl}
                alt={message.content || "Generated image"}
                className="mb-2 max-h-[480px] w-full rounded-xl border border-border object-contain"
                loading="lazy"
              />
            )}
            {message.content ? (
              <ReactMarkdown>{message.content}</ReactMarkdown>
            ) : streaming && !message.imageUrl ? (
              <span className="inline-flex items-center gap-1">
                <span className="ekam-dot" />
                <span className="ekam-dot" />
                <span className="ekam-dot" />
              </span>
            ) : null}
          </div>
        )}
      </div>
      {isUser && (
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary border border-border">
          <User className="h-4 w-4 text-muted-foreground" />
        </div>
      )}
    </div>
  );
}
