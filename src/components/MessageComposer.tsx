import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Edit3,
  FileText,
  Image as ImageIcon,
  Loader2,
  Mic,
  Paperclip,
  Send,
  Smile,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import { Message } from '../types';
import { formatDuration } from '../utils/formatters';

const EMOJI_LIST = [
  '😀', '😂', '🥹', '😍', '🤩', '😎', '🤔', '🙌',
  '👍', '👎', '❤️', '🔥', '🎉', '👏', '🙏', '💯',
  '😮', '😢', '😡', '🤝', '✨', '🚀', '⚡', '🎧',
  '📞', '🎥', '🖥️', '📎', '✅', '❌', '👀', '💬',
];

interface MessageComposerProps {
  convId: string;
  enterToSend: boolean;
  accentColor: string;
  replyingTo: Message | null;
  editingMessage: Message | null;
  onCancelReply: () => void;
  onCancelEdit: () => void;
  onSendText: (text: string) => Promise<void>;
  onSaveEdit: (msgId: string, newText: string) => Promise<void>;
  onSendFile: (file: File, kind: 'image' | 'video' | 'file') => Promise<void>;
  onSendVoice: (blob: Blob, durationSec: number) => Promise<void>;
  onTyping: () => void;
  uploadProgress: number | null;
}

export const MessageComposer: React.FC<MessageComposerProps> = React.memo(
  ({
    convId,
    enterToSend,
    accentColor,
    replyingTo,
    editingMessage,
    onCancelReply,
    onCancelEdit,
    onSendText,
    onSaveEdit,
    onSendFile,
    onSendVoice,
    onTyping,
    uploadProgress,
  }) => {
    const [text, setText] = useState('');
    const [showEmoji, setShowEmoji] = useState(false);
    const [showAttach, setShowAttach] = useState(false);
    const [isRecording, setIsRecording] = useState(false);
    const [recordSec, setRecordSec] = useState(0);
    const [sending, setSending] = useState(false);

    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const mediaInputRef = useRef<HTMLInputElement | null>(null);
    const docInputRef = useRef<HTMLInputElement | null>(null);
    const mediaRecorderRef = useRef<MediaRecorder | null>(null);
    const audioChunksRef = useRef<Blob[]>([]);
    const recordTimerRef = useRef<number | null>(null);
    const recordStartRef = useRef<number>(0);

    // Sync editing text when user clicks "Edit" on a message
    useEffect(() => {
      if (editingMessage) {
        setText(editingMessage.text);
        requestAnimationFrame(() => {
          textareaRef.current?.focus();
          resizeTextarea();
        });
      }
    }, [editingMessage]);

    // Reset draft when switching conversation
    useEffect(() => {
      setText('');
      setShowEmoji(false);
      setShowAttach(false);
      if (textareaRef.current) {
        textareaRef.current.style.height = '40px';
      }
    }, [convId]);

    useEffect(() => {
      if (replyingTo) {
        textareaRef.current?.focus();
      }
    }, [replyingTo]);

    const resizeTextarea = useCallback(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.style.height = '40px';
      const next = Math.min(140, Math.max(40, el.scrollHeight));
      el.style.height = `${next}px`;
    }, []);

    const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
      setText(e.target.value);
      resizeTextarea();
      onTyping();
    };

    const submitCurrentMessage = useCallback(async () => {
      const trimmed = text.trim();
      if (!trimmed || sending) return;

      // Keep draft cleared immediately for zero-lag feel & keep keyboard open!
      const currentText = trimmed;
      setText('');
      if (textareaRef.current) {
        textareaRef.current.style.height = '40px';
        textareaRef.current.focus();
      }

      setSending(true);
      try {
        if (editingMessage) {
          await onSaveEdit(editingMessage.id, currentText);
        } else {
          await onSendText(currentText);
        }
      } catch (err) {
        // Restore text if network send failed
        setText(currentText);
        console.error('Send error:', err);
      } finally {
        setSending(false);
        requestAnimationFrame(() => {
          textareaRef.current?.focus();
        });
      }
    }, [text, sending, editingMessage, onSaveEdit, onSendText]);

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (enterToSend && e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        void submitCurrentMessage();
      }
    };

    const insertEmoji = (emoji: string) => {
      const el = textareaRef.current;
      if (!el) {
        setText((prev) => prev + emoji);
        return;
      }
      const start = el.selectionStart ?? text.length;
      const end = el.selectionEnd ?? text.length;
      const updated = text.slice(0, start) + emoji + text.slice(end);
      setText(updated);
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + emoji.length;
        el.setSelectionRange(pos, pos);
        resizeTextarea();
      });
    };

    const startRecording = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const recorder = new MediaRecorder(stream);
        audioChunksRef.current = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) audioChunksRef.current.push(e.data);
        };
        recorder.start();
        mediaRecorderRef.current = recorder;
        recordStartRef.current = Date.now();
        setRecordSec(0);
        setIsRecording(true);
        recordTimerRef.current = window.setInterval(() => {
          setRecordSec(Math.floor((Date.now() - recordStartRef.current) / 1000));
        }, 500);
      } catch (err) {
        console.error('Microphone access denied:', err);
      }
    };

    const stopRecording = (send: boolean) => {
      const recorder = mediaRecorderRef.current;
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      if (!recorder) {
        setIsRecording(false);
        return;
      }
      const duration = Math.max(1, Math.round((Date.now() - recordStartRef.current) / 1000));
      recorder.onstop = () => {
        recorder.stream.getTracks().forEach((t) => t.stop());
        if (send && audioChunksRef.current.length > 0) {
          const blob = new Blob(audioChunksRef.current, {
            type: recorder.mimeType || 'audio/webm',
          });
          void onSendVoice(blob, duration);
        }
        audioChunksRef.current = [];
      };
      recorder.stop();
      mediaRecorderRef.current = null;
      setIsRecording(false);
      setRecordSec(0);
    };

    const handleFilePicked = (
      e: React.ChangeEvent<HTMLInputElement>,
      fallbackKind: 'image' | 'video' | 'file'
    ) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      setShowAttach(false);
      if (!file) return;
      const kind = file.type.startsWith('image/')
        ? 'image'
        : file.type.startsWith('video/')
          ? 'video'
          : fallbackKind;
      void onSendFile(file, kind);
    };

    return (
      <div className="shrink-0 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 px-3 sm:px-4 py-2.5 relative z-20">
        {/* Upload Progress Bar */}
        {uploadProgress !== null && (
          <div className="mb-2 flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
            <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
            <div className="flex-1 h-1.5 bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-600 transition-all duration-150"
                style={{ width: `${uploadProgress}%` }}
              />
            </div>
            <span className="font-mono-tabular">{uploadProgress}%</span>
          </div>
        )}

        {/* Reply / Edit Context Strip */}
        {(replyingTo || editingMessage) && (
          <div className="mb-2 flex items-center justify-between gap-3 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs">
            <div className="min-w-0 flex items-center gap-2">
              {editingMessage ? (
                <Edit3 className="w-3.5 h-3.5 text-teal-600 shrink-0" />
              ) : (
                <span className="w-1 h-6 rounded-full bg-teal-600 shrink-0" />
              )}
              <div className="min-w-0">
                <p className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                  {editingMessage
                    ? 'Editing message'
                    : `Replying to ${replyingTo?.senderName}`}
                </p>
                <p className="text-slate-500 dark:text-slate-400 truncate">
                  {editingMessage
                    ? editingMessage.text
                    : replyingTo?.text || `[${replyingTo?.type}]`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={editingMessage ? onCancelEdit : onCancelReply}
              aria-label="Cancel"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-800 dark:hover:text-white"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Emoji Drawer */}
        {showEmoji && (
          <div className="mb-2 p-2.5 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 grid grid-cols-8 gap-1">
            {EMOJI_LIST.map((em) => (
              <button
                key={em}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => insertEmoji(em)}
                className="h-9 rounded-lg hover:bg-slate-200/70 dark:hover:bg-slate-700 text-lg flex items-center justify-center transition-colors"
              >
                {em}
              </button>
            ))}
          </div>
        )}

        {/* Attachment Menu */}
        {showAttach && (
          <div className="mb-2 flex items-center gap-2 p-2 rounded-2xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <button
              type="button"
              onClick={() => mediaInputRef.current?.click()}
              className="flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-white dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
            >
              <ImageIcon className="w-4 h-4 text-teal-600" />
              <span>Photo / Video</span>
            </button>
            <button
              type="button"
              onClick={() => docInputRef.current?.click()}
              className="flex items-center gap-2 px-3 py-2 rounded-xl hover:bg-white dark:hover:bg-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 min-h-[40px]"
            >
              <FileText className="w-4 h-4 text-sky-600" />
              <span>Document</span>
            </button>
          </div>
        )}

        <input
          ref={mediaInputRef}
          type="file"
          accept="image/*,video/*"
          className="hidden"
          onChange={(e) => handleFilePicked(e, 'image')}
        />
        <input
          ref={docInputRef}
          type="file"
          className="hidden"
          onChange={(e) => handleFilePicked(e, 'file')}
        />

        {/* Recording Bar or Input Row */}
        {isRecording ? (
          <div className="flex items-center justify-between gap-3 py-1">
            <div className="flex items-center gap-2.5 text-rose-600 dark:text-rose-400">
              <span className="w-2.5 h-2.5 rounded-full bg-rose-600 animate-pulse" />
              <span className="text-sm font-medium">Recording voice note</span>
              <span className="text-sm font-mono-tabular">{formatDuration(recordSec)}</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => stopRecording(false)}
                className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-rose-600 min-h-[44px] min-w-[44px] flex items-center justify-center"
                aria-label="Discard voice message"
              >
                <Trash2 className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => stopRecording(true)}
                style={{ backgroundColor: accentColor }}
                className="px-4 py-2.5 rounded-xl text-white text-sm font-medium flex items-center gap-2 min-h-[44px]"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Send</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="flex items-end gap-1.5 sm:gap-2">
            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setShowEmoji((prev) => !prev);
                setShowAttach(false);
              }}
              aria-label="Emoji picker"
              className="p-2.5 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
            >
              <Smile className="w-5 h-5" />
            </button>

            <button
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                setShowAttach((prev) => !prev);
                setShowEmoji(false);
              }}
              aria-label="Attach file"
              className="p-2.5 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
            >
              <Paperclip className="w-5 h-5" />
            </button>

            <textarea
              ref={textareaRef}
              rows={1}
              value={text}
              onChange={handleChange}
              onKeyDown={handleKeyDown}
              placeholder="Message..."
              enterKeyHint={enterToSend ? 'send' : 'enter'}
              className="flex-1 resize-none rounded-2xl bg-slate-100 dark:bg-slate-800 px-3.5 py-2.5 text-[15px] leading-snug text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-600/50 overflow-y-auto"
              style={{ minHeight: '40px', maxHeight: '140px' }}
            />

            {text.trim().length > 0 || editingMessage ? (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void submitCurrentMessage()}
                disabled={!text.trim() || sending}
                style={{ backgroundColor: accentColor }}
                aria-label="Send message"
                className="p-2.5 rounded-xl text-white hover:opacity-95 disabled:opacity-50 transition-opacity min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
              >
                <Send className="w-5 h-5" />
              </button>
            ) : (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => void startRecording()}
                aria-label="Record voice message"
                className="p-2.5 rounded-xl text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center shrink-0"
              >
                <Mic className="w-5 h-5" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }
);

MessageComposer.displayName = 'MessageComposer';
