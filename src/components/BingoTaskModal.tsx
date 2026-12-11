import { useState } from "react";
import { CheckCircle2, Trash2, UserCheck, X } from "lucide-react";
import { normalizeText } from "../core/bingoLogic";
import type { BingoEntry, BingoTask } from "../types";

interface BingoTaskModalProps {
  task: BingoTask;
  existingEntry?: BingoEntry;
  onClose: () => void;
  onSave: (taskId: string, partnerLabel: string) => void;
  onClear: (taskId: string) => void;
}

export default function BingoTaskModal({
  task,
  existingEntry,
  onClose,
  onSave,
  onClear,
}: BingoTaskModalProps) {
  const isEditing = Boolean(existingEntry?.partnerLabel);
  const [partnerInput, setPartnerInput] = useState(existingEntry?.partnerLabel ?? "");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeText(partnerInput);
    if (!cleaned) {
      setError("Lütfen tanıştığın kişinin takma adını veya oyuncu kodunu yaz.");
      return;
    }
    onSave(task.id, cleaned);
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-[#0B1F4B]/55 p-3 backdrop-blur-xs animate-fade-in sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm overflow-hidden rounded-3xl bg-white shadow-2xl ring-1 ring-blue-100 animate-slide-up"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div
          className={`flex items-start justify-between gap-3 px-5 py-4 text-white ${
            isEditing
              ? "bg-gradient-to-r from-emerald-600 to-teal-600"
              : "bg-gradient-to-r from-[#0B1F4B] via-[#0F3389] to-[#0B4CF5]"
          }`}
        >
          <div className="space-y-1">
            <span className="inline-flex rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
              Görev #{task.order + 1} {isEditing ? "• Düzenle" : ""}
            </span>
            <h2 className="font-display text-base font-bold leading-snug">
              {task.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-white/15 p-1.5 text-white transition hover:bg-white/25"
            aria-label="Kapat"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="space-y-1.5">
            <label
              htmlFor="partner-input"
              className="flex items-center gap-1.5 text-xs font-bold text-[#0B1F4B]"
            >
              <UserCheck className="h-4 w-4 text-[#0B4CF5]" />
              Tanıştığın kişinin takma adı veya oyuncu kodu
            </label>
            <input
              id="partner-input"
              type="text"
              autoFocus
              autoComplete="off"
              maxLength={32}
              value={partnerInput}
              onChange={(e) => {
                setPartnerInput(e.target.value);
                setError(null);
              }}
              placeholder="Örn: Zeynep veya BGK-205"
              className="w-full rounded-2xl border border-blue-200 bg-[#F8FBFF] px-4 py-3 text-sm font-semibold text-[#0B1F4B] placeholder:font-normal placeholder:text-slate-400 focus:border-[#0B4CF5] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#0B4CF5]/20"
            />
            {error && (
              <p className="text-xs font-semibold text-rose-600">{error}</p>
            )}
          </div>

          <div className="flex flex-col gap-2">
            <button
              type="submit"
              className={`flex min-h-[46px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-bold text-white shadow-sm transition active:scale-[0.99] ${
                isEditing
                  ? "bg-emerald-600 hover:bg-emerald-700"
                  : "bg-[#0B4CF5] hover:bg-[#093CC2]"
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {isEditing ? "Değişikliği Kaydet" : "Görevi Tamamla"}
            </button>

            {isEditing && (
              <button
                type="button"
                onClick={() => onClear(task.id)}
                className="flex min-h-[42px] w-full items-center justify-center gap-1.5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Bu Kutuyu Temizle
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
}
