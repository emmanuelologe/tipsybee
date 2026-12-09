"use client";

import { useCallback, useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  FileSpreadsheet,
  FolderPlus,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type { Difficulty, Word } from "@/lib/db/schema";
import { parseWordImportText } from "@/lib/imports/parser";
import { wordInputSchema, type WordInput } from "@/lib/validation/schemas";
import { cn } from "@/lib/utils";

export interface WordPackSummaryItem {
  id: string;
  name: string;
  description: string;
  totalWords: number;
  easyCount: number;
  mediumCount: number;
  hardCount: number;
}

interface WordPackDetailResponse {
  pack: {
    id: string;
    name: string;
    description: string;
    words: Word[];
  };
}

interface PreviewRow {
  localId: string;
  spelling: string;
  difficulty: string;
  hintOne: string;
  hintTwo: string;
  definition: string;
  exampleSentence: string;
  pronunciationText: string;
  category: string;
}

interface ValidatedPreviewRow {
  row: PreviewRow;
  validData: WordInput | null;
  errors: string[];
  isDuplicate: boolean;
}

interface WordBankManagerProps {
  roomCode?: string;
  initialPacks?: WordPackSummaryItem[];
  onPacksChanged?: (packs: WordPackSummaryItem[]) => void;
  onLoadWordsToGame?: (wordPackId: string) => Promise<void>;
}

function makeLocalId(): string {
  return Math.random().toString(36).slice(2, 10);
}

export function WordBankManager({
  roomCode,
  initialPacks = [],
  onPacksChanged,
  onLoadWordsToGame,
}: WordBankManagerProps) {
  const [packs, setPacks] = useState<WordPackSummaryItem[]>(initialPacks);
  const [selectedPackId, setSelectedPackId] = useState<string>(
    initialPacks[0]?.id ?? "",
  );
  const [savedWords, setSavedWords] = useState<Word[]>([]);
  const [loadingPack, setLoadingPack] = useState(false);

  const [newPackName, setNewPackName] = useState("");
  const [newPackDesc, setNewPackDesc] = useState("");
  const [creatingPack, setCreatingPack] = useState(false);
  const [confirmDeletePack, setConfirmDeletePack] = useState(false);

  const [rawImportText, setRawImportText] = useState("");
  const [previewRows, setPreviewRows] = useState<PreviewRow[]>([]);
  const [savingImport, setSavingImport] = useState(false);
  const [loadingToGame, setLoadingToGame] = useState(false);

  const [editingWordId, setEditingWordId] = useState<string | null>(null);
  const [editWordDraft, setEditWordDraft] = useState<PreviewRow | null>(null);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  const roomQuery = roomCode
    ? `?roomCode=${encodeURIComponent(roomCode)}`
    : "";

  const refreshPacks = useCallback(
    async (preferredId?: string) => {
      const response = await fetch(`/api/word-packs${roomQuery}`, {
        cache: "no-store",
      });
      if (!response.ok) return;
      const data = (await response.json()) as { packs: WordPackSummaryItem[] };
      setPacks(data.packs);
      onPacksChanged?.(data.packs);

      if (preferredId && data.packs.some((p) => p.id === preferredId)) {
        setSelectedPackId(preferredId);
      } else if (
        data.packs.length > 0 &&
        !data.packs.some((p) => p.id === selectedPackId)
      ) {
        setSelectedPackId(data.packs[0].id);
      } else if (data.packs.length === 0) {
        setSelectedPackId("");
        setSavedWords([]);
      }
    },
    [onPacksChanged, roomQuery, selectedPackId],
  );

  const loadPackDetail = useCallback(
    async (packId: string) => {
      if (!packId) {
        setSavedWords([]);
        return;
      }

      setLoadingPack(true);
      try {
        const response = await fetch(
          `/api/word-packs/${encodeURIComponent(packId)}${roomQuery}`,
          { cache: "no-store" },
        );
        if (!response.ok) return;
        const data = (await response.json()) as WordPackDetailResponse;
        setSavedWords(data.pack.words);
      } finally {
        setLoadingPack(false);
      }
    },
    [roomQuery],
  );

  useEffect(() => {
    if (initialPacks.length > 0) return;
    let active = true;

    fetch(`/api/word-packs${roomQuery}`, { cache: "no-store" })
      .then((res) =>
        res.ok
          ? (res.json() as Promise<{ packs: WordPackSummaryItem[] }>)
          : null,
      )
      .then((data) => {
        if (!active || !data) return;
        setPacks(data.packs);
        onPacksChanged?.(data.packs);
        if (data.packs.length > 0) {
          setSelectedPackId(data.packs[0].id);
        }
      })
      .catch(() => {
        // Ignore initial fetch errors; user can still create a pack.
      });

    return () => {
      active = false;
    };
  }, [initialPacks.length, onPacksChanged, roomQuery]);

  useEffect(() => {
    if (!selectedPackId) return;
    let active = true;

    fetch(`/api/word-packs/${encodeURIComponent(selectedPackId)}${roomQuery}`, {
      cache: "no-store",
    })
      .then((res) => (res.ok ? (res.json() as Promise<WordPackDetailResponse>) : null))
      .then((data) => {
        if (!active || !data) return;
        setSavedWords(data.pack.words);
      })
      .catch(() => {
        // Handled cleanly without clearing prior view.
      });

    return () => {
      active = false;
    };
  }, [roomQuery, selectedPackId]);

  const existingSpellingsSet = useMemo(
    () => new Set(savedWords.map((w) => w.spelling.trim().toLowerCase())),
    [savedWords],
  );

  const validatedPreview: ValidatedPreviewRow[] = useMemo(() => {
    const seenInPreview = new Set<string>();

    return previewRows.map((row) => {
      const parsed = wordInputSchema.safeParse({
        spelling: row.spelling,
        difficulty: row.difficulty.trim().toLowerCase(),
        hintOne: row.hintOne,
        hintTwo: row.hintTwo,
        definition: row.definition,
        exampleSentence: row.exampleSentence,
        pronunciationText: row.pronunciationText,
        category: row.category,
      });

      if (!parsed.success) {
        return {
          row,
          validData: null,
          errors: parsed.error.issues.map((i) => i.message),
          isDuplicate: false,
        };
      }

      const key = parsed.data.spelling.trim().toLowerCase();
      if (existingSpellingsSet.has(key)) {
        return {
          row,
          validData: null,
          errors: [`"${parsed.data.spelling}" already exists in this pack.`],
          isDuplicate: true,
        };
      }

      if (seenInPreview.has(key)) {
        return {
          row,
          validData: null,
          errors: [`"${parsed.data.spelling}" is duplicated in preview.`],
          isDuplicate: true,
        };
      }

      seenInPreview.add(key);
      return {
        row,
        validData: parsed.data,
        errors: [],
        isDuplicate: false,
      };
    });
  }, [existingSpellingsSet, previewRows]);

  const validPreviewWords = useMemo(
    () =>
      validatedPreview
        .map((item) => item.validData)
        .filter((item): item is WordInput => item !== null),
    [validatedPreview],
  );

  async function handleCreatePack(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!newPackName.trim() || creatingPack) return;

    setCreatingPack(true);
    setFeedback(null);

    try {
      const response = await fetch(`/api/word-packs${roomQuery}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: newPackName.trim(),
          description: newPackDesc.trim(),
          words: [],
        }),
      });
      const data = (await response.json()) as {
        pack?: { id: string; name: string };
        error?: string;
      };
      if (!response.ok || !data.pack) {
        setFeedback({
          type: "error",
          message: data.error ?? "Could not create word pack.",
        });
        return;
      }

      setNewPackName("");
      setNewPackDesc("");
      setFeedback({
        type: "success",
        message: `Created pack "${data.pack.name}".`,
      });
      await refreshPacks(data.pack.id);
      await loadPackDetail(data.pack.id);
    } finally {
      setCreatingPack(false);
    }
  }

  async function handleDeletePack() {
    if (!selectedPackId) return;
    setFeedback(null);

    const response = await fetch(
      `/api/word-packs/${encodeURIComponent(selectedPackId)}${roomQuery}`,
      { method: "DELETE" },
    );

    if (!response.ok) {
      setFeedback({ type: "error", message: "Failed to delete word pack." });
      return;
    }

    setConfirmDeletePack(false);
    setFeedback({ type: "success", message: "Word pack deleted." });
    await refreshPacks();
  }

  function loadRawTextIntoPreview(text: string) {
    setFeedback(null);
    const parsed = parseWordImportText(
      text,
      savedWords.map((w) => w.spelling),
    );

    if (parsed.rows.length === 0 && parsed.errors.length > 0) {
      setFeedback({
        type: "error",
        message:
          parsed.errors[0]?.messages.join(" ") ??
          "Could not parse import text.",
      });
      return;
    }

    const mapped: PreviewRow[] = parsed.rows.map((r) => ({
      localId: makeLocalId(),
      spelling: r.data?.spelling ?? r.raw.spelling ?? r.raw.word ?? "",
      difficulty:
        r.data?.difficulty ?? r.raw.difficulty ?? r.raw.level ?? "medium",
      hintOne:
        r.data?.hintOne ??
        r.raw.hint_one ??
        r.raw.hintone ??
        r.raw["hint one"] ??
        r.raw.hint1 ??
        r.raw.hint_1 ??
        "",
      hintTwo:
        r.data?.hintTwo ??
        r.raw.hint_two ??
        r.raw.hinttwo ??
        r.raw["hint two"] ??
        r.raw.hint2 ??
        r.raw.hint_2 ??
        "",
      definition: r.data?.definition ?? r.raw.definition ?? r.raw.meaning ?? "",
      exampleSentence:
        r.data?.exampleSentence ??
        r.raw.example_sentence ??
        r.raw.examplesentence ??
        r.raw["example sentence"] ??
        r.raw.example ??
        "",
      pronunciationText:
        r.data?.pronunciationText ??
        r.raw.pronunciation_text ??
        r.raw.pronunciationtext ??
        r.raw["pronunciation text"] ??
        r.raw.pronunciation ??
        "",
      category: r.data?.category ?? r.raw.category ?? r.raw.topic ?? "",
    }));

    setPreviewRows(mapped);
  }

  async function handleFileUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    setRawImportText(text);
    loadRawTextIntoPreview(text);
    event.target.value = "";
  }

  function updatePreviewField(
    localId: string,
    field: keyof Omit<PreviewRow, "localId">,
    value: string,
  ) {
    setPreviewRows((prev) =>
      prev.map((r) => (r.localId === localId ? { ...r, [field]: value } : r)),
    );
  }

  function removePreviewRow(localId: string) {
    setPreviewRows((prev) => prev.filter((r) => r.localId !== localId));
  }

  async function handleSavePreviewWords() {
    if (!selectedPackId || validPreviewWords.length === 0 || savingImport) {
      return;
    }

    setSavingImport(true);
    setFeedback(null);

    try {
      const response = await fetch(
        `/api/word-packs/${encodeURIComponent(selectedPackId)}/words${roomQuery}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ words: validPreviewWords }),
        },
      );

      const data = (await response.json()) as {
        words?: Word[];
        error?: string;
      };
      if (!response.ok) {
        setFeedback({
          type: "error",
          message: data.error ?? "Failed to save words.",
        });
        return;
      }

      const savedCount = data.words?.length ?? validPreviewWords.length;
      setPreviewRows([]);
      setRawImportText("");
      setFeedback({
        type: "success",
        message: `Saved ${savedCount} word(s) to the pack.`,
      });
      await Promise.all([
        refreshPacks(selectedPackId),
        loadPackDetail(selectedPackId),
      ]);
    } finally {
      setSavingImport(false);
    }
  }

  async function handleSaveWordEdit() {
    if (!selectedPackId || !editingWordId || !editWordDraft) return;
    setFeedback(null);

    const parsed = wordInputSchema.safeParse({
      spelling: editWordDraft.spelling,
      difficulty: editWordDraft.difficulty.trim().toLowerCase(),
      hintOne: editWordDraft.hintOne,
      hintTwo: editWordDraft.hintTwo,
      definition: editWordDraft.definition,
      exampleSentence: editWordDraft.exampleSentence,
      pronunciationText: editWordDraft.pronunciationText,
      category: editWordDraft.category,
    });

    if (!parsed.success) {
      setFeedback({
        type: "error",
        message: parsed.error.issues[0]?.message ?? "Invalid word fields.",
      });
      return;
    }

    const response = await fetch(
      `/api/word-packs/${encodeURIComponent(selectedPackId)}/words/${encodeURIComponent(editingWordId)}${roomQuery}`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(parsed.data),
      },
    );

    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setFeedback({
        type: "error",
        message: data.error ?? "Failed to update word.",
      });
      return;
    }

    setEditingWordId(null);
    setEditWordDraft(null);
    setFeedback({ type: "success", message: "Word updated." });
    await Promise.all([
      refreshPacks(selectedPackId),
      loadPackDetail(selectedPackId),
    ]);
  }

  async function handleDeleteSavedWord(wordId: string) {
    if (!selectedPackId) return;
    setFeedback(null);

    const response = await fetch(
      `/api/word-packs/${encodeURIComponent(selectedPackId)}/words/${encodeURIComponent(wordId)}${roomQuery}`,
      { method: "DELETE" },
    );

    if (!response.ok) {
      setFeedback({ type: "error", message: "Failed to delete word." });
      return;
    }

    setFeedback({ type: "success", message: "Word removed from pack." });
    await Promise.all([
      refreshPacks(selectedPackId),
      loadPackDetail(selectedPackId),
    ]);
  }

  const selectedPack = packs.find((p) => p.id === selectedPackId);

  return (
    <div className="space-y-6">
      {feedback ? (
        <div
          className={cn(
            "flex items-start gap-2.5 rounded-2xl border-2 p-4 text-sm font-semibold text-tb-navy",
            feedback.type === "success"
              ? "border-tb-mint bg-tb-mint/20"
              : "border-tb-coral bg-tb-coral/15",
          )}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-tb-navy" />
          ) : (
            <AlertTriangle className="mt-0.5 size-5 shrink-0 text-tb-coral" />
          )}
          <span className="flex-1">{feedback.message}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="rounded-lg p-1 hover:bg-white/60"
            aria-label="Dismiss message"
          >
            <X className="size-4" />
          </button>
        </div>
      ) : null}

      {/* Pack Selection & Creation */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-xl">
            <FileSpreadsheet className="size-5 text-tb-blue" />
            Reusable Word Packs
          </CardTitle>
          <CardDescription>
            Select an existing pack or create a new one, then import words via
            CSV upload or copy-paste.
          </CardDescription>
        </CardHeader>

        <CardContent className="space-y-5">
          {packs.length > 0 ? (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {packs.map((pack) => {
                const isSelected = pack.id === selectedPackId;
                return (
                  <button
                    key={pack.id}
                    type="button"
                    onClick={() => {
                      setSelectedPackId(pack.id);
                      setConfirmDeletePack(false);
                    }}
                    className={cn(
                      "min-h-12 rounded-2xl border-2 p-3.5 text-left transition-colors cursor-pointer",
                      isSelected
                        ? "border-tb-blue bg-tb-blue/8"
                        : "border-border bg-tb-cream/60 hover:bg-tb-cream",
                    )}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate font-display text-base font-bold text-tb-navy">
                        {pack.name}
                      </span>
                      <Badge variant={isSelected ? "blue" : "outline"}>
                        {pack.totalWords} words
                      </Badge>
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                      <Badge variant="mint">Easy {pack.easyCount}</Badge>
                      <Badge variant="yellow">Med {pack.mediumCount}</Badge>
                      <Badge variant="coral">Hard {pack.hardCount}</Badge>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="rounded-xl bg-tb-cream p-4 text-sm font-medium text-muted-foreground">
              No word packs yet. Create your first word pack below.
            </p>
          )}

          <form
            onSubmit={(e) => void handleCreatePack(e)}
            className="grid gap-3 rounded-2xl border border-border bg-tb-cream/70 p-4 sm:grid-cols-[1fr_1fr_auto]"
          >
            <input
              type="text"
              value={newPackName}
              onChange={(e) => setNewPackName(e.target.value)}
              placeholder="New pack name (e.g. Party Night Vol. 1)"
              className="h-12 rounded-xl border border-border bg-white px-3.5 text-sm font-semibold text-tb-navy outline-none focus:border-tb-blue"
              required
            />
            <input
              type="text"
              value={newPackDesc}
              onChange={(e) => setNewPackDesc(e.target.value)}
              placeholder="Optional description"
              className="h-12 rounded-xl border border-border bg-white px-3.5 text-sm text-tb-navy outline-none focus:border-tb-blue"
            />
            <Button
              type="submit"
              variant="secondary"
              disabled={creatingPack || !newPackName.trim()}
            >
              <FolderPlus />
              Create Pack
            </Button>
          </form>

          {selectedPack ? (
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
              <div className="text-sm">
                <span className="font-bold text-tb-navy">
                  Selected: {selectedPack.name}
                </span>{" "}
                <span className="text-muted-foreground">
                  ({selectedPack.totalWords} saved words)
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {onLoadWordsToGame && selectedPack.totalWords > 0 ? (
                  <Button
                    variant="default"
                    size="sm"
                    disabled={loadingToGame}
                    onClick={async () => {
                      setLoadingToGame(true);
                      try {
                        await onLoadWordsToGame(selectedPack.id);
                      } finally {
                        setLoadingToGame(false);
                      }
                    }}
                    className="min-h-12"
                  >
                    <Plus />
                    {loadingToGame
                      ? "Loading..."
                      : "Load Unused Words Into Game"}
                  </Button>
                ) : null}

                {confirmDeletePack ? (
                  <div className="flex items-center gap-2">
                    <Button
                      variant="destructive"
                      size="sm"
                      onClick={() => void handleDeletePack()}
                      className="min-h-12"
                    >
                      Confirm Delete
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setConfirmDeletePack(false)}
                      className="min-h-12"
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setConfirmDeletePack(true)}
                    className="min-h-12"
                  >
                    <Trash2 />
                    Delete Pack
                  </Button>
                )}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {/* CSV Upload / Copy-Paste Import */}
      {selectedPack ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              Import Words into &ldquo;{selectedPack.name}&rdquo;
            </CardTitle>
            <CardDescription>
              Supports CSV upload or copy-pasted CSV/tab-separated rows with
              required columns{" "}
              <code className="rounded bg-muted px-1 py-0.5 text-xs">
                spelling, difficulty, hint_one, hint_two, definition
              </code>{" "}
              (both <code className="text-xs">snake_case</code> and{" "}
              <code className="text-xs">camelCase</code> headers accepted).
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex h-12 cursor-pointer items-center gap-2 rounded-xl border-2 border-border bg-white px-4 text-sm font-semibold text-tb-navy hover:bg-muted">
                <Upload className="size-4 text-tb-blue" />
                Upload CSV / TSV File
                <input
                  type="file"
                  accept=".csv,.tsv,.txt"
                  onChange={(e) => void handleFileUpload(e)}
                  className="hidden"
                />
              </label>

              <Button
                variant="outline"
                onClick={() => {
                  const template = [
                    "spelling,difficulty,hint_one,hint_two,definition,example_sentence,pronunciation_text,category",
                    "Chrysalis,hard,Starts with Ch,Butterfly pupa stage,A protective case around a pupa.,The butterfly emerged from its chrysalis.,kris-uh-lis,Nature",
                  ].join("\n");
                  setRawImportText(template);
                  loadRawTextIntoPreview(template);
                }}
              >
                Load Sample Row
              </Button>
            </div>

            <textarea
              rows={5}
              value={rawImportText}
              onChange={(e) => setRawImportText(e.target.value)}
              placeholder="Paste CSV or tab-separated spreadsheet rows here (including header row)..."
              className="w-full rounded-2xl border-2 border-border bg-tb-cream/60 p-3.5 font-mono text-xs text-tb-navy outline-none focus:border-tb-blue"
            />

            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="accent"
                disabled={!rawImportText.trim()}
                onClick={() => loadRawTextIntoPreview(rawImportText)}
              >
                Parse &amp; Preview Words
              </Button>
              {previewRows.length > 0 ? (
                <Button
                  variant="outline"
                  onClick={() => setPreviewRows([])}
                >
                  Clear Preview
                </Button>
              ) : null}
            </div>

            {/* Editable Preview Table */}
            {validatedPreview.length > 0 ? (
              <div className="space-y-3 border-t border-border pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="mint">
                      {validPreviewWords.length} valid
                    </Badge>
                    <Badge
                      variant={
                        validatedPreview.length - validPreviewWords.length > 0
                          ? "coral"
                          : "outline"
                      }
                    >
                      {validatedPreview.length - validPreviewWords.length}{" "}
                      flagged
                    </Badge>
                  </div>

                  <Button
                    variant="success"
                    disabled={validPreviewWords.length === 0 || savingImport}
                    onClick={() => void handleSavePreviewWords()}
                  >
                    <Save />
                    {savingImport
                      ? "Saving..."
                      : `Save ${validPreviewWords.length} Valid Word(s)`}
                  </Button>
                </div>

                <div className="space-y-3">
                  {validatedPreview.map(({ row, errors, isDuplicate }) => (
                    <div
                      key={row.localId}
                      className={cn(
                        "space-y-2.5 rounded-2xl border-2 p-3.5",
                        errors.length > 0
                          ? isDuplicate
                            ? "border-tb-yellow bg-tb-yellow/15"
                            : "border-tb-coral bg-tb-coral/10"
                          : "border-tb-mint bg-tb-mint/10",
                      )}
                    >
                      <div className="grid gap-2 sm:grid-cols-[1.2fr_0.8fr_auto]">
                        <input
                          type="text"
                          value={row.spelling}
                          onChange={(e) =>
                            updatePreviewField(
                              row.localId,
                              "spelling",
                              e.target.value,
                            )
                          }
                          placeholder="Spelling *"
                          className="h-11 rounded-xl border border-border bg-white px-3 text-sm font-bold text-tb-navy"
                        />
                        <select
                          value={row.difficulty.toLowerCase()}
                          onChange={(e) =>
                            updatePreviewField(
                              row.localId,
                              "difficulty",
                              e.target.value,
                            )
                          }
                          className="h-11 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-tb-navy"
                        >
                          <option value="easy">easy</option>
                          <option value="medium">medium</option>
                          <option value="hard">hard</option>
                        </select>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => removePreviewRow(row.localId)}
                          aria-label="Remove preview row"
                          className="min-h-11"
                        >
                          <Trash2 className="size-4 text-tb-coral" />
                        </Button>
                      </div>

                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={row.hintOne}
                          onChange={(e) =>
                            updatePreviewField(
                              row.localId,
                              "hintOne",
                              e.target.value,
                            )
                          }
                          placeholder="Hint 1 *"
                          className="h-11 rounded-xl border border-border bg-white px-3 text-xs text-tb-navy"
                        />
                        <input
                          type="text"
                          value={row.hintTwo}
                          onChange={(e) =>
                            updatePreviewField(
                              row.localId,
                              "hintTwo",
                              e.target.value,
                            )
                          }
                          placeholder="Hint 2 *"
                          className="h-11 rounded-xl border border-border bg-white px-3 text-xs text-tb-navy"
                        />
                      </div>

                      <input
                        type="text"
                        value={row.definition}
                        onChange={(e) =>
                          updatePreviewField(
                            row.localId,
                            "definition",
                            e.target.value,
                          )
                        }
                        placeholder="Definition *"
                        className="h-11 w-full rounded-xl border border-border bg-white px-3 text-xs text-tb-navy"
                      />

                      <div className="grid gap-2 sm:grid-cols-3">
                        <input
                          type="text"
                          value={row.exampleSentence}
                          onChange={(e) =>
                            updatePreviewField(
                              row.localId,
                              "exampleSentence",
                              e.target.value,
                            )
                          }
                          placeholder="Example sentence (optional)"
                          className="h-10 rounded-xl border border-border bg-white px-3 text-xs text-tb-navy"
                        />
                        <input
                          type="text"
                          value={row.pronunciationText}
                          onChange={(e) =>
                            updatePreviewField(
                              row.localId,
                              "pronunciationText",
                              e.target.value,
                            )
                          }
                          placeholder="Pronunciation text (optional)"
                          className="h-10 rounded-xl border border-border bg-white px-3 text-xs text-tb-navy"
                        />
                        <input
                          type="text"
                          value={row.category}
                          onChange={(e) =>
                            updatePreviewField(
                              row.localId,
                              "category",
                              e.target.value,
                            )
                          }
                          placeholder="Category (optional)"
                          className="h-10 rounded-xl border border-border bg-white px-3 text-xs text-tb-navy"
                        />
                      </div>

                      {errors.length > 0 ? (
                        <p className="text-xs font-bold text-tb-coral">
                          {errors.join(" • ")}
                        </p>
                      ) : null}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </CardContent>
        </Card>
      ) : null}

      {/* Saved Words List */}
      {selectedPack ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-xl">
              Saved Words ({savedWords.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {loadingPack ? (
              <p className="text-sm text-muted-foreground">Loading words...</p>
            ) : savedWords.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                No words saved in this pack yet.
              </p>
            ) : (
              savedWords.map((word) => {
                const isEditing = editingWordId === word.id && editWordDraft;

                if (isEditing && editWordDraft) {
                  return (
                    <div
                      key={word.id}
                      className="space-y-2.5 rounded-2xl border-2 border-tb-blue bg-tb-cream/60 p-4"
                    >
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={editWordDraft.spelling}
                          onChange={(e) =>
                            setEditWordDraft({
                              ...editWordDraft,
                              spelling: e.target.value,
                            })
                          }
                          className="h-11 rounded-xl border border-border bg-white px-3 text-sm font-bold text-tb-navy"
                        />
                        <select
                          value={editWordDraft.difficulty}
                          onChange={(e) =>
                            setEditWordDraft({
                              ...editWordDraft,
                              difficulty: e.target.value as Difficulty,
                            })
                          }
                          className="h-11 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-tb-navy"
                        >
                          <option value="easy">easy</option>
                          <option value="medium">medium</option>
                          <option value="hard">hard</option>
                        </select>
                      </div>
                      <div className="grid gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={editWordDraft.hintOne}
                          onChange={(e) =>
                            setEditWordDraft({
                              ...editWordDraft,
                              hintOne: e.target.value,
                            })
                          }
                          className="h-11 rounded-xl border border-border bg-white px-3 text-xs text-tb-navy"
                        />
                        <input
                          type="text"
                          value={editWordDraft.hintTwo}
                          onChange={(e) =>
                            setEditWordDraft({
                              ...editWordDraft,
                              hintTwo: e.target.value,
                            })
                          }
                          className="h-11 rounded-xl border border-border bg-white px-3 text-xs text-tb-navy"
                        />
                      </div>
                      <input
                        type="text"
                        value={editWordDraft.definition}
                        onChange={(e) =>
                          setEditWordDraft({
                            ...editWordDraft,
                            definition: e.target.value,
                          })
                        }
                        className="h-11 w-full rounded-xl border border-border bg-white px-3 text-xs text-tb-navy"
                      />
                      <div className="flex gap-2">
                        <Button
                          variant="success"
                          size="sm"
                          onClick={() => void handleSaveWordEdit()}
                          className="min-h-11"
                        >
                          <Save />
                          Save
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditingWordId(null);
                            setEditWordDraft(null);
                          }}
                          className="min-h-11"
                        >
                          Cancel
                        </Button>
                      </div>
                    </div>
                  );
                }

                return (
                  <div
                    key={word.id}
                    className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-border bg-tb-cream/60 p-3.5"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-display text-base font-extrabold text-tb-navy">
                          {word.spelling}
                        </span>
                        <Badge
                          variant={
                            word.difficulty === "easy"
                              ? "mint"
                              : word.difficulty === "medium"
                                ? "yellow"
                                : "coral"
                          }
                        >
                          {word.difficulty}
                        </Badge>
                        {word.category ? (
                          <Badge variant="lavender">{word.category}</Badge>
                        ) : null}
                      </div>
                      <p className="text-xs font-medium text-tb-navy/85">
                        {word.definition}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        H1: {word.hintOne} • H2: {word.hintTwo}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          setEditingWordId(word.id);
                          setEditWordDraft({
                            localId: word.id,
                            spelling: word.spelling,
                            difficulty: word.difficulty,
                            hintOne: word.hintOne,
                            hintTwo: word.hintTwo,
                            definition: word.definition,
                            exampleSentence: word.exampleSentence ?? "",
                            pronunciationText: word.pronunciationText ?? "",
                            category: word.category ?? "",
                          });
                        }}
                        aria-label={`Edit ${word.spelling}`}
                        className="min-h-11"
                      >
                        <Edit3 className="size-4" />
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void handleDeleteSavedWord(word.id)}
                        aria-label={`Delete ${word.spelling}`}
                        className="min-h-11"
                      >
                        <Trash2 className="size-4 text-tb-coral" />
                      </Button>
                    </div>
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
