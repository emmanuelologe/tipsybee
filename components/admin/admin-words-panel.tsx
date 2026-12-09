"use client";

import { useState } from "react";
import { CheckCircle2 } from "lucide-react";

import { WordBankManager } from "@/components/word-bank/word-bank-manager";
import { useAdminController } from "./admin-context";

export function AdminWordsPanel() {
  const { state, submitAction } = useAdminController();
  const [loadedBanner, setLoadedBanner] = useState<string | null>(null);

  return (
    <div className="space-y-4">
      {loadedBanner ? (
        <div className="flex items-center gap-2 rounded-2xl border-2 border-tb-mint bg-tb-mint/20 p-3.5 text-sm font-bold text-tb-navy">
          <CheckCircle2 className="size-5 shrink-0" />
          <span>{loadedBanner}</span>
        </div>
      ) : null}

      <WordBankManager
        roomCode={state.roomCode}
        onLoadWordsToGame={async (wordPackId) => {
          setLoadedBanner(null);
          const res = await submitAction({
            action: "append_words_from_pack",
            wordPackId,
          });
          if (res.ok) {
            setLoadedBanner(
              `Added ${res.addedCount ?? 0} unused word(s) to Room ${state.roomCode}.`,
            );
          }
        }}
      />
    </div>
  );
}
