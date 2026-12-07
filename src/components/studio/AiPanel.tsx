"use client";

import { Brain, ChevronDown, LoaderCircle, RefreshCw, Save, Sparkles, WandSparkles } from "lucide-react";
import { useEffect, useState } from "react";
import { analyzeActiveImage, fetchModelOptions, saveAiConfig } from "@/lib/client-ai";
import { useActiveImage, useStudio } from "@/lib/store";
import { toast } from "@/lib/toast";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/control";
import { Section } from "@/components/ui/section";
import { Switch } from "@/components/ui/switch";

/**
 * AI provider panel: OpenAI-compatible endpoint configuration (preset, base
 * URL, API key), auto model fetch, and the smart-context analyzer.
 */
export function AiPanel({ hasImage }: { hasImage: boolean }) {
  const aiConfig = useStudio((state) => state.aiConfig);
  const aiPresets = useStudio((state) => state.aiPresets);
  const preferredProvider = useStudio((state) => state.preferredProvider);
  const setPreferredProvider = useStudio((state) => state.setPreferredProvider);
  const image = useActiveImage();

  const [preset, setPreset] = useState(aiConfig?.preset ?? "openai");
  const [baseUrl, setBaseUrl] = useState(aiConfig?.baseUrl ?? "");
  const [apiKey, setApiKey] = useState("");
  const [model, setModel] = useState(aiConfig?.model ?? "");
  const [visionModel, setVisionModel] = useState(aiConfig?.visionModel ?? "");
  const [saving, setSaving] = useState(false);
  const [loadingModels, setLoadingModels] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [modelPickerOpen, setModelPickerOpen] = useState(false);

  const selectedPreset = aiPresets.find((entry) => entry.id === preset);
  const configured = Boolean(aiConfig?.configured);

  useEffect(() => {
    if (!aiConfig) return;
    setPreset(aiConfig.preset);
    setBaseUrl(aiConfig.baseUrl);
    setModel(aiConfig.model);
    setVisionModel(aiConfig.visionModel);
  }, [aiConfig]);

  const applyPreset = (id: string) => {
    setPreset(id);
    const next = aiPresets.find((entry) => entry.id === id);
    if (next) {
      setBaseUrl(next.baseUrl);
      if (!aiConfig || aiConfig.preset !== id) {
        setModel(next.model ?? "");
        setVisionModel(next.visionModel ?? "");
      }
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      const config = await saveAiConfig({
        preset,
        baseUrl: baseUrl.trim(),
        // Blank key is fine: the server keeps the stored key for the same
        // endpoint, so re-saving model picks never requires re-pasting.
        apiKey: apiKey.trim(),
        model: model.trim(),
        visionModel: visionModel.trim(),
      });
      toast({
        variant: "success",
        title: "AI provider saved",
        description: `${config.baseUrl} · ${config.model || "auto model"}`,
      });
      setApiKey("");
    } catch (error) {
      toast({
        variant: "error",
        title: "Could not save",
        description: error instanceof Error ? error.message : "Unknown error.",
      });
    } finally {
      setSaving(false);
    }
  };

  const refreshModels = async () => {
    setLoadingModels(true);
    try {
      const options = await fetchModelOptions(true);
      setModelPickerOpen(true);
      toast({
        title: `Found ${options.total} models`,
        description: `${options.imageModels.length} image-capable · ${options.visionModels.length} vision-capable`,
      });
    } catch (error) {
      toast({
        variant: "error",
        title: "Model fetch failed",
        description: error instanceof Error ? error.message : "Unknown error.",
      });
    } finally {
      setLoadingModels(false);
    }
  };

  const runSmartContext = async () => {
    if (!image) return;
    setAnalyzing(true);
    try {
      await analyzeActiveImage(image.id);
    } finally {
      setAnalyzing(false);
    }
  };

  return (
    <Section
      title="AI provider"
      action={
        <Chip tone={configured ? "accent" : "neutral"}>
          {configured ? (aiConfig?.source === "runtime" ? "runtime" : "env") : "on-device"}
        </Chip>
      }
      hint="OpenAI-compatible"
    >
      <div className="space-y-2">
        <Field label="Provider">
          <div className="relative">
            <select
              value={preset}
              onChange={(event) => applyPreset(event.target.value)}
              aria-label="AI provider"
              className="h-11 w-full appearance-none rounded-lg border border-line bg-ink-950/60 px-3 pr-10 text-[14px] text-zinc-100 outline-none transition-colors focus:border-accent/60"
            >
              {aiPresets.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.label}
                </option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
          </div>
          {selectedPreset?.detail ? (
            <p className="mt-2 line-clamp-2 text-[11px] leading-snug text-zinc-500">{selectedPreset.detail}</p>
          ) : null}
        </Field>

        <Field label="Base URL">
          <input
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
            placeholder="https://api.openai.com/v1"
            spellCheck={false}
            className={inputClass}
          />
        </Field>

        <Field label={configured ? `API key (${aiConfig?.apiKeyMask || "none"})` : "API key"}>
          <input
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
            type="password"
            placeholder={configured ? "saved — paste to replace" : selectedPreset?.needsKey ? "required" : "optional for local runtimes"}
            autoComplete="off"
            className={inputClass}
          />
        </Field>

        <div className="grid grid-cols-[1fr_auto] items-end gap-2">
          <Field label="Image model">
            <input
              value={model}
              onChange={(event) => setModel(event.target.value)}
              placeholder="auto"
              spellCheck={false}
              className={inputClass}
            />
          </Field>
          <Button variant="ghost" size="sm" onClick={() => void refreshModels()} disabled={!configured || loadingModels} title="Fetch model list from the endpoint">
            {loadingModels ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <RefreshCw className="h-3 w-3" />}
            Fetch
          </Button>
        </div>

        {modelPickerOpen ? <ModelPicker kind="image" value={model} onSelect={setModel} onDone={() => setModelPickerOpen(false)} /> : null}

        <Field label="Vision model (smart context)">
          <input
            value={visionModel}
            onChange={(event) => setVisionModel(event.target.value)}
            placeholder="auto"
            spellCheck={false}
            className={inputClass}
          />
        </Field>

        <div className="flex gap-2">
          <Button variant="secondary" size="sm" className="flex-1" onClick={() => void save()} disabled={saving}>
            {saving ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
            Save
          </Button>
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            onClick={() => void runSmartContext()}
            disabled={!hasImage || analyzing || !configured}
            title={configured ? "Analyse this frame and suggest settings" : "Configure a provider first"}
          >
            {analyzing ? <LoaderCircle className="h-3 w-3 animate-spin text-accent" /> : <Brain className="h-3 w-3" />}
            Smart context
          </Button>
        </div>

        <div className="flex min-h-11 items-center justify-between gap-3 rounded-lg bg-ink-950/40 px-3 py-2">
          <span className="text-[12px] text-zinc-300">
            Use this provider for upscale jobs
            <span className="block text-[12px] text-zinc-500">Off = studio auto-select (on-device engine unless configured)</span>
          </span>
          <Switch
            checked={preferredProvider === "openai-compat"}
            onCheckedChange={(checked) => setPreferredProvider(checked ? "openai-compat" : "auto")}
            aria-label="Use this provider for upscale jobs"
          />
        </div>

        <p className="flex items-start gap-1 text-[12px] leading-snug text-zinc-600">
          <WandSparkles className="mt-1 h-3 w-3 shrink-0" />
          Works with OpenAI, Gemini, OpenRouter, Groq, Together, local runtimes (Ollama, LM Studio,
          vLLM) and any custom OpenAI-compatible endpoint. Upscaling uses /images/edits; smart
          context uses vision chat.
        </p>
      </div>
    </Section>
  );
}

const inputClass =
  "w-full rounded-lg border border-line bg-ink-950/60 px-3 py-2 font-mono text-[12px] text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-accent/50";

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] font-medium text-zinc-400">{label}</span>
      {children}
    </label>
  );
}

function ModelPicker({
  kind,
  value,
  onSelect,
  onDone,
}: {
  kind: "image";
  value: string;
  onSelect: (model: string) => void;
  onDone: () => void;
}) {
  const [options, setOptions] = useState<string[]>([]);
  const [filter, setFilter] = useState("");

  useEffect(() => {
    void fetchModelOptions()
      .then((result) => setOptions(kind === "image" ? result.imageModels : result.visionModels))
      .catch(() => setOptions([]));
  }, [kind]);

  const visible = options.filter((id) => id.includes(filter.toLowerCase())).slice(0, 60);

  return (
    <div className="rounded-lg border border-line bg-ink-950/70 p-2">
      <div className="mb-2 flex items-center gap-2">
        <Sparkles className="h-3 w-3 text-accent" />
        <input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder="filter models…"
          aria-label="Filter models"
          className="flex-1 rounded border border-line bg-ink-900 px-2 py-1 font-mono text-[12px] text-zinc-200 outline-none focus:border-accent/40"
        />
        <button type="button" onClick={onDone} className="min-h-11 min-w-11 text-[12px] text-zinc-500 hover:text-zinc-300">
          close
        </button>
      </div>
      <div className="max-h-32 overflow-y-auto">
        {visible.length ? (
          visible.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                onSelect(id);
                onDone();
              }}
              className={cn(
                "block min-h-11 w-full truncate rounded px-2 py-1 text-left font-mono text-[12px] transition-colors",
                id === value ? "bg-accent/10 text-accent" : "text-zinc-400 hover:bg-white/5 hover:text-zinc-200",
              )}
            >
              {id}
            </button>
          ))
        ) : (
          <p className="px-2 py-1 text-[12px] text-zinc-600">No models matched.</p>
        )}
      </div>
    </div>
  );
}
