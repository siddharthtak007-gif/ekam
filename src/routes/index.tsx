import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Sparkles, Plus, MessageSquare, Menu, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChatMessage, type ChatMsg } from "@/components/ekam/ChatMessage";
import { ChatInput } from "@/components/ekam/ChatInput";
import { SuggestionGrid } from "@/components/ekam/SuggestionGrid";
import { toast } from "sonner";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Ekam — Your AI assistant" },
      {
        name: "description",
        content:
          "Ekam is a fast, friendly AI assistant for chat, brainstorming, coding, writing, and more.",
      },
      { property: "og:title", content: "Ekam — Your AI assistant" },
      {
        property: "og:description",
        content: "Chat with Ekam, a fast and friendly AI assistant.",
      },
    ],
  }),
  component: EkamHome,
});

type Conversation = { id: string; title: string; messages: ChatMsg[] };

function EkamHome() {
  const [conversations, setConversations] = useState<Conversation[]>([
    { id: crypto.randomUUID(), title: "New chat", messages: [] },
  ]);
  const [activeId, setActiveId] = useState(conversations[0].id);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const active = conversations.find((c) => c.id === activeId)!;

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [active.messages]);

  const updateActive = (updater: (c: Conversation) => Conversation) => {
    setConversations((prev) => prev.map((c) => (c.id === activeId ? updater(c) : c)));
  };

  const newChat = () => {
    const c: Conversation = { id: crypto.randomUUID(), title: "New chat", messages: [] };
    setConversations((prev) => [c, ...prev]);
    setActiveId(c.id);
    setSidebarOpen(false);
  };

  const detectImagePrompt = (text: string): string | null => {
    const t = text.trim();
    const re =
      /^\s*(?:\/image|\/img|\/imagine)\s+(.+)/i;
    const m = t.match(re);
    if (m) return m[1].trim();
    const intent =
      /\b(generate|create|make|draw|paint|design|render|show me|give me)\b[^.?!]*\b(image|picture|photo|illustration|art|artwork|drawing|painting|logo|wallpaper|poster|sketch|render)\b/i;
    if (intent.test(t)) return t;
    return null;
  };

  const send = async (text?: string) => {
    const content = (text ?? input).trim();
    if (!content || isLoading) return;
    setInput("");

    const userMsg: ChatMsg = { role: "user", content };
    const baseMessages = [...active.messages, userMsg];
    const imagePrompt = detectImagePrompt(content);

    updateActive((c) => ({
      ...c,
      title: c.messages.length === 0 ? content.slice(0, 40) : c.title,
      messages: [
        ...baseMessages,
        { role: "assistant", content: "", kind: imagePrompt ? "image" : "text" },
      ],
    }));
    setIsLoading(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      if (imagePrompt) {
        const resp = await fetch("/api/image", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt: imagePrompt }),
          signal: controller.signal,
        });

        if (!resp.ok) {
          let msg = "Image generation failed.";
          try {
            const j = await resp.json();
            if (j?.error) msg = j.error;
          } catch {}
          if (resp.status === 429) toast.error("Rate limit reached. Try again in a moment.");
          else if (resp.status === 402)
            toast.error("AI credits exhausted. Add credits in Settings → Workspace → Usage.");
          else toast.error(msg);
          updateActive((c) => ({ ...c, messages: c.messages.slice(0, -1) }));
          return;
        }

        const data = (await resp.json()) as { imageUrl: string; text?: string };
        updateActive((c) => {
          const next = [...c.messages];
          next[next.length - 1] = {
            role: "assistant",
            kind: "image",
            imageUrl: data.imageUrl,
            content: data.text || "",
          };
          return { ...c, messages: next };
        });
        return;
      }

      const resp = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: baseMessages }),
        signal: controller.signal,
      });

      if (!resp.ok || !resp.body) {
        let msg = "Failed to reach Ekam.";
        try {
          const j = await resp.json();
          if (j?.error) msg = j.error;
        } catch {}
        if (resp.status === 429) toast.error("Rate limit reached. Try again in a moment.");
        else if (resp.status === 402) toast.error("AI credits exhausted. Add credits in Settings → Workspace → Usage.");
        else toast.error(msg);
        updateActive((c) => ({ ...c, messages: c.messages.slice(0, -1) }));
        return;
      }

      const reader = resp.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let assistant = "";
      let done = false;

      const flushAssistant = () => {
        updateActive((c) => {
          const next = [...c.messages];
          next[next.length - 1] = { role: "assistant", content: assistant };
          return { ...c, messages: next };
        });
      };

      while (!done) {
        const { done: rd, value } = await reader.read();
        if (rd) break;
        buffer += decoder.decode(value, { stream: true });

        let nl: number;
        while ((nl = buffer.indexOf("\n")) !== -1) {
          let line = buffer.slice(0, nl);
          buffer = buffer.slice(nl + 1);
          if (line.endsWith("\r")) line = line.slice(0, -1);
          if (!line || line.startsWith(":")) continue;
          if (!line.startsWith("data: ")) continue;
          const json = line.slice(6).trim();
          if (json === "[DONE]") {
            done = true;
            break;
          }
          try {
            const parsed = JSON.parse(json);
            const delta = parsed.choices?.[0]?.delta?.content as string | undefined;
            if (delta) {
              assistant += delta;
              flushAssistant();
            }
          } catch {
            buffer = line + "\n" + buffer;
            break;
          }
        }
      }
    } catch (e: unknown) {
      if ((e as { name?: string })?.name === "AbortError") {
        // user stopped — keep partial
      } else {
        console.error(e);
        toast.error("Something went wrong while talking to Ekam.");
        updateActive((c) => ({ ...c, messages: c.messages.slice(0, -1) }));
      }
    } finally {
      setIsLoading(false);
      abortRef.current = null;
    }
  };

  const stop = () => abortRef.current?.abort();

  const isEmpty = active.messages.length === 0;

  return (
    <div className="flex h-screen w-full bg-background text-foreground">
      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 w-72 transform border-r border-sidebar-border bg-sidebar transition-transform md:static md:translate-x-0 ${
          sidebarOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between p-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-brand">
              <Sparkles className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-base font-semibold tracking-tight">ekam</span>
          </div>
          <button
            onClick={() => setSidebarOpen(false)}
            className="md:hidden text-muted-foreground hover:text-foreground"
            aria-label="Close menu"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="px-3">
          <Button
            onClick={newChat}
            className="w-full justify-start gap-2 rounded-xl bg-secondary text-secondary-foreground hover:bg-accent"
            variant="secondary"
          >
            <Plus className="h-4 w-4" /> New chat
          </Button>
        </div>

        <div className="mt-6 px-3">
          <div className="px-2 pb-2 text-xs uppercase tracking-wider text-muted-foreground">
            Recent
          </div>
          <div className="space-y-1">
            {conversations.map((c) => (
              <button
                key={c.id}
                onClick={() => {
                  setActiveId(c.id);
                  setSidebarOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors ${
                  c.id === activeId
                    ? "bg-sidebar-accent text-sidebar-accent-foreground"
                    : "text-sidebar-foreground hover:bg-sidebar-accent/60"
                }`}
              >
                <MessageSquare className="h-4 w-4 shrink-0 text-muted-foreground" />
                <span className="truncate">{c.title}</span>
              </button>
            ))}
          </div>
        </div>
      </aside>

      {sidebarOpen && (
        <div
          className="fixed inset-0 z-20 bg-black/40 md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Main */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-border px-4 py-3 md:px-6">
          <button
            onClick={() => setSidebarOpen(true)}
            className="md:hidden text-muted-foreground hover:text-foreground"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium text-muted-foreground">Ekam</span>
            <span className="rounded-full border border-border bg-card px-2 py-0.5 text-[10px] uppercase tracking-wider text-muted-foreground">
              preview
            </span>
          </div>
          <div className="w-5 md:hidden" />
        </header>

        <div ref={scrollRef} className="flex-1 overflow-y-auto">
          {isEmpty ? (
            <div className="mx-auto flex h-full max-w-2xl flex-col items-center justify-center px-4 py-10">
              <h1 className="text-center text-4xl font-semibold tracking-tight sm:text-5xl">
                <span className="text-gradient-brand">Hello</span>, I'm Ekam.
              </h1>
              <p className="mt-3 text-center text-sm text-muted-foreground sm:text-base">
                How can I help you today?
              </p>
              <div className="mt-10 w-full">
                <SuggestionGrid onPick={(p) => send(p)} />
              </div>
            </div>
          ) : (
            <div className="mx-auto flex max-w-3xl flex-col gap-5 px-4 py-8 sm:px-6">
              {active.messages.map((m, i) => (
                <ChatMessage
                  key={i}
                  message={m}
                  streaming={isLoading && i === active.messages.length - 1 && m.role === "assistant"}
                />
              ))}
            </div>
          )}
        </div>

        <div className="border-t border-border bg-background/80 backdrop-blur">
          <div className="mx-auto w-full max-w-3xl px-4 py-4 sm:px-6">
            <ChatInput
              value={input}
              onChange={setInput}
              onSend={() => send()}
              onStop={stop}
              isLoading={isLoading}
            />
            <p className="mt-2 text-center text-[11px] text-muted-foreground">
              Ekam can make mistakes. Verify important info.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
