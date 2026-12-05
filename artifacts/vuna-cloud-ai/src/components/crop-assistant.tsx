import { type FormEvent, useEffect, useRef, useState } from 'react';
import { useAskCropAssistant, type AlertSeverity, type CropAssistantMessage } from '@workspace/api-client-react';
import { Bot, Send, Sparkles } from 'lucide-react';
import { getLanguage, t } from '@/lib/i18n';

export type CropAssistantContext = {
  cropType: string;
  province?: string | null;
  likelyIssue?: string | null;
  severity?: AlertSeverity | null;
  confidence?: number | null;
  guidance?: string | null;
};

type ImageAttachment = { base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' };

const starterQuestions = [
  'How do I confirm this in the field?',
  'What can I do this week to limit spread?',
  'Which neighbouring crops are at risk?',
];

export function apiErrorMessage(error: unknown, fallback: string): string {
  const data = (error as { data?: { error?: unknown } } | null)?.data;
  return typeof data?.error === 'string' && !data.error.startsWith('[') ? data.error : fallback;
}

/** Chat panel for follow-up questions about one assessment or alert. History lives only in this component. */
export function CropAssistant({ context, image, resetKey }: { context: CropAssistantContext; image?: ImageAttachment; resetKey: string }) {
  const [messages, setMessages] = useState<CropAssistantMessage[]>([]);
  const [draft, setDraft] = useState('');
  const ask = useAskCropAssistant();
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setMessages([]); setDraft(''); ask.reset(); }, [resetKey]);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages.length, ask.isPending]);

  const send = (text: string) => {
    const question = text.trim();
    if (!question || ask.isPending) return;
    const next: CropAssistantMessage[] = [...messages, { role: 'user', content: question.slice(0, 2000) }].slice(-20) as CropAssistantMessage[];
    setMessages(next);
    setDraft('');
    ask.mutate(
      { data: { messages: next, context, imageBase64: image?.base64 ?? null, mimeType: image?.mimeType ?? null, language: getLanguage() } },
      { onSuccess: (result) => setMessages((current) => [...current, { role: 'assistant', content: result.reply }]) },
    );
  };
  const onSubmit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); send(draft); };

  return <div className="crop-assistant">
    <div className="assistant-head"><span className="assistant-icon"><Bot size={16} /></span><div><strong>{t('Ask the crop assistant')}</strong><small>{context.likelyIssue ? t('Follow-up questions about this assessment. Each answer uses Replit credits.') : t('Follow-up questions about this alert. Each answer uses Replit credits.')}</small></div></div>
    <div className="assistant-messages" ref={listRef} aria-live="polite">
      {messages.length === 0 && <div className="assistant-starters">{starterQuestions.map((q) => <button type="button" key={q} onClick={() => send(t(q))} disabled={ask.isPending}><Sparkles size={12} />{t(q)}</button>)}</div>}
      {messages.map((message, index) => <div key={index} className={`assistant-bubble ${message.role}`}>{message.content}</div>)}
      {ask.isPending && <div className="assistant-bubble assistant typing"><span /><span /><span /></div>}
    </div>
    {ask.isError && <p className="inline-error">{apiErrorMessage(ask.error, t('The assistant could not answer. Please try again.'))}</p>}
    <form className="assistant-input" onSubmit={onSubmit}>
      <input value={draft} onChange={(e) => setDraft(e.target.value)} maxLength={2000} placeholder={t('e.g. Is it safe to harvest nearby rows?')} aria-label={t('Question for the crop assistant')} />
      <button className="button button-primary small" disabled={ask.isPending || !draft.trim()} aria-label={t('Send question')}><Send size={14} /></button>
    </form>
    <small className="assistant-note">{t('AI guidance, not a confirmed diagnosis. Check with an AGRITEX extension officer before treating.')}</small>
  </div>;
}
