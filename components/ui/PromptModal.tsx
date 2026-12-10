import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';

export interface PromptModalState {
  title: string;
  label?: string;
  initialValue?: string;
  placeholder?: string;
  submitLabel?: string;
  onSubmit: (value: string) => void | Promise<void>;
}

/** In-page text prompt modal that replaces native browser window.prompt dialogs. */
export const PromptModal: React.FC<{
  prompt: PromptModalState | null;
  onClose: () => void;
}> = ({ prompt, onClose }) => {
  const [value, setValue] = useState(prompt?.initialValue ?? '');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    setValue(prompt?.initialValue ?? '');
    setSubmitting(false);
  }, [prompt]);

  if (!prompt) return null;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const trimmed = value.trim();
    if (!trimmed || submitting) return;
    setSubmitting(true);
    try {
      await prompt.onSubmit(trimmed);
      onClose();
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[260] grid place-items-center bg-slate-950/60 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <form
        onSubmit={e => void handleSubmit(e)}
        onClick={e => e.stopPropagation()}
        className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-black text-slate-900">{prompt.title}</h3>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close dialog"
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X size={16} />
          </button>
        </div>

        <label className="block space-y-1.5 text-xs font-bold text-slate-700">
          {prompt.label && <span>{prompt.label}</span>}
          <input
            autoFocus
            value={value}
            onChange={e => setValue(e.target.value)}
            placeholder={prompt.placeholder}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200"
          />
        </label>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-600 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={!value.trim() || submitting}
            className="rounded-xl bg-orange-600 px-4 py-2 text-xs font-black text-white shadow-sm hover:bg-orange-700 disabled:opacity-50"
          >
            {prompt.submitLabel || 'Save'}
          </button>
        </div>
      </form>
    </div>
  );
};
