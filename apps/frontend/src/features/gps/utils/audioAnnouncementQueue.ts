let pendingAnnouncements: string[] = [];
let isSpeaking = false;

function playNextAnnouncement(): void {
  if (
    isSpeaking ||
    pendingAnnouncements.length === 0 ||
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return;
  }

  const text = pendingAnnouncements.shift();
  if (!text) return;

  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'pt-BR';
  utterance.rate = 1.02;
  utterance.onend = () => {
    isSpeaking = false;
    playNextAnnouncement();
  };
  utterance.onerror = () => {
    isSpeaking = false;
    playNextAnnouncement();
  };
  isSpeaking = true;
  window.speechSynthesis.speak(utterance);
}

/** Adiciona anúncios de voz em ordem, evitando que uma parcial corte outra mensagem. */
export function enqueueVoiceAnnouncement(text: string): boolean {
  if (
    typeof window === 'undefined' ||
    !('speechSynthesis' in window) ||
    typeof SpeechSynthesisUtterance === 'undefined'
  ) {
    return false;
  }
  const normalized = text.trim();
  if (!normalized) return false;
  pendingAnnouncements.push(normalized);
  playNextAnnouncement();
  return true;
}

export function clearVoiceAnnouncements(): void {
  pendingAnnouncements = [];
  isSpeaking = false;
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
