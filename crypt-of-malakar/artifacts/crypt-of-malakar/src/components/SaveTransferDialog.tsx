import { useState } from "react";
import { decodeSaveCode, type SaveData } from "@/lib/saveGame";

export function SaveTransferDialog({
  mode,
  exportCode,
  onClose,
  onCopy,
  onDownload,
  onImport,
}: {
  mode: "export" | "import";
  exportCode: string;
  onClose: () => void;
  onCopy: () => void;
  onDownload: () => void;
  onImport: (save: SaveData) => void;
}) {
  const [code, setCode] = useState("");
  const [candidate, setCandidate] = useState<SaveData | null>(null);
  const [message, setMessage] = useState("");
  const buttonClass =
    "rounded-sm border-2 border-[color:var(--color-gold)] bg-black/75 px-2 py-2 font-pixel text-[7px] text-[color:var(--color-gold)]";

  const validate = () => {
    const save = decodeSaveCode(code);
    if (!save) {
      setCandidate(null);
      setMessage("INVALID OR CORRUPT SAVE CODE");
      return;
    }
    setCandidate(save);
    setMessage(`VALID SAVE · D${save.depth} · LV.${save.heroLevel}`);
  };

  return (
    <div
      className="absolute inset-0 z-[55] flex items-center justify-center rounded-sm bg-black/90 p-3"
      role="dialog"
      aria-modal="true"
      aria-label={mode === "export" ? "Export save" : "Import save"}
      data-testid={`save-${mode}-dialog`}
      onClick={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === "Escape") {
          event.preventDefault();
          onClose();
        }
      }}
    >
      <div className="gba-panel w-full max-w-[320px] p-3">
        <h2 className="mb-2 text-center font-pixel text-[9px] text-[color:var(--color-gold)]">
          {mode === "export" ? "EXPORT SAVE" : "IMPORT SAVE"}
        </h2>
        {mode === "export" ? (
          <>
            <p className="mb-2 font-pixel text-[7px] leading-relaxed text-[color:var(--color-bone)]">
              Copy this code or download it as a text file. Keep it somewhere safe.
            </p>
            <textarea
              readOnly
              aria-label="Save export code"
              data-testid="save-export-code"
              value={exportCode}
              className="h-20 w-full resize-none rounded-sm border border-[color:var(--color-bone)]/50 bg-black p-2 font-mono text-[8px] leading-relaxed text-[color:var(--color-bone)]"
              onFocus={(event) => event.currentTarget.select()}
            />
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={onCopy} className={`${buttonClass} flex-1`}>COPY CODE</button>
              <button type="button" onClick={onDownload} className={`${buttonClass} flex-1`}>DOWNLOAD</button>
            </div>
            <button type="button" onClick={onClose} className={`${buttonClass} mt-2 w-full`}>CLOSE</button>
          </>
        ) : (
          <>
            <p className="mb-2 font-pixel text-[7px] leading-relaxed text-[color:var(--color-bone)]">
              Paste a Crypt of Malakar save code below. Your current save will not change until you confirm.
            </p>
            <textarea
              aria-label="Save import code"
              data-testid="save-import-code"
              value={code}
              onChange={(event) => {
                setCode(event.target.value);
                setCandidate(null);
                setMessage("");
              }}
              className="h-20 w-full resize-none rounded-sm border border-[color:var(--color-bone)]/50 bg-black p-2 font-mono text-[8px] leading-relaxed text-[color:var(--color-bone)]"
              autoFocus
            />
            {message && (
              <div role="status" aria-live="polite" className={`mt-2 font-pixel text-[7px] ${candidate ? "text-[color:var(--color-gold)]" : "text-red-300"}`}>
                {message}
              </div>
            )}
            {candidate ? (
              <>
                <p className="mt-2 font-pixel text-[7px] leading-relaxed text-red-200">
                  This replaces the current save. Confirm only if you want to overwrite it.
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    data-testid="confirm-save-import"
                    onClick={() => onImport(candidate)}
                    className={`${buttonClass} flex-1`}
                  >
                    CONFIRM OVERWRITE
                  </button>
                  <button type="button" onClick={onClose} className={buttonClass}>CANCEL</button>
                </div>
              </>
            ) : (
              <div className="mt-3 flex gap-2">
                <button type="button" onClick={validate} className={`${buttonClass} flex-1`}>VALIDATE</button>
                <button type="button" onClick={onClose} className={buttonClass}>CANCEL</button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
