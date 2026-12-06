export type KokoroLanguageGroup =
  | 'English (US)'
  | 'English (UK)'
  | 'Japanese'
  | 'Spanish'
  | 'French'
  | 'Hindi'
  | 'Italian'
  | 'Portuguese'
  | 'Mandarin Chinese';

export interface KokoroVoiceOption {
  id: string;
  label: string;
  language: KokoroLanguageGroup;
  gender: 'Female' | 'Male';
  phonemizerLang: 'en-us' | 'en';
}

export const KOKORO_VOICES: readonly KokoroVoiceOption[] = [
  // English (US)
  { id: 'af_heart', label: 'Heart (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_alloy', label: 'Alloy (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_aoede', label: 'Aoede (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_bella', label: 'Bella (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_jessica', label: 'Jessica (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_kore', label: 'Kore (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_nicole', label: 'Nicole (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_nova', label: 'Nova (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_river', label: 'River (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_sarah', label: 'Sarah (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'af_sky', label: 'Sky (F)', language: 'English (US)', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'am_adam', label: 'Adam (M)', language: 'English (US)', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'am_echo', label: 'Echo (M)', language: 'English (US)', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'am_eric', label: 'Eric (M)', language: 'English (US)', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'am_fenrir', label: 'Fenrir (M)', language: 'English (US)', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'am_liam', label: 'Liam (M)', language: 'English (US)', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'am_michael', label: 'Michael (M)', language: 'English (US)', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'am_onyx', label: 'Onyx (M)', language: 'English (US)', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'am_puck', label: 'Puck (M)', language: 'English (US)', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'am_santa', label: 'Santa (M)', language: 'English (US)', gender: 'Male', phonemizerLang: 'en-us' },

  // English (UK)
  { id: 'bf_alice', label: 'Alice (F)', language: 'English (UK)', gender: 'Female', phonemizerLang: 'en' },
  { id: 'bf_emma', label: 'Emma (F)', language: 'English (UK)', gender: 'Female', phonemizerLang: 'en' },
  { id: 'bf_isabella', label: 'Isabella (F)', language: 'English (UK)', gender: 'Female', phonemizerLang: 'en' },
  { id: 'bf_lily', label: 'Lily (F)', language: 'English (UK)', gender: 'Female', phonemizerLang: 'en' },
  { id: 'bm_daniel', label: 'Daniel (M)', language: 'English (UK)', gender: 'Male', phonemizerLang: 'en' },
  { id: 'bm_fable', label: 'Fable (M)', language: 'English (UK)', gender: 'Male', phonemizerLang: 'en' },
  { id: 'bm_george', label: 'George (M)', language: 'English (UK)', gender: 'Male', phonemizerLang: 'en' },
  { id: 'bm_lewis', label: 'Lewis (M)', language: 'English (UK)', gender: 'Male', phonemizerLang: 'en' },

  // Japanese
  { id: 'jf_alpha', label: 'Alpha (F)', language: 'Japanese', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'jf_gongitsune', label: 'Gongitsune (F)', language: 'Japanese', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'jf_nezumi', label: 'Nezumi (F)', language: 'Japanese', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'jf_tebukuro', label: 'Tebukuro (F)', language: 'Japanese', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'jm_kumo', label: 'Kumo (M)', language: 'Japanese', gender: 'Male', phonemizerLang: 'en-us' },

  // Spanish
  { id: 'ef_dora', label: 'Dora (F)', language: 'Spanish', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'em_alex', label: 'Alex (M)', language: 'Spanish', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'em_santa', label: 'Santa (M)', language: 'Spanish', gender: 'Male', phonemizerLang: 'en-us' },

  // French
  { id: 'ff_siwis', label: 'Siwis (F)', language: 'French', gender: 'Female', phonemizerLang: 'en-us' },

  // Hindi
  { id: 'hf_alpha', label: 'Alpha (F)', language: 'Hindi', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'hf_beta', label: 'Beta (F)', language: 'Hindi', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'hm_omega', label: 'Omega (M)', language: 'Hindi', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'hm_psi', label: 'Psi (M)', language: 'Hindi', gender: 'Male', phonemizerLang: 'en-us' },

  // Italian
  { id: 'if_sara', label: 'Sara (F)', language: 'Italian', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'im_nicola', label: 'Nicola (M)', language: 'Italian', gender: 'Male', phonemizerLang: 'en-us' },

  // Portuguese
  { id: 'pf_dora', label: 'Dora (F)', language: 'Portuguese', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'pm_alex', label: 'Alex (M)', language: 'Portuguese', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'pm_santa', label: 'Santa (M)', language: 'Portuguese', gender: 'Male', phonemizerLang: 'en-us' },

  // Mandarin Chinese
  { id: 'zf_xiaobei', label: 'Xiaobei (F)', language: 'Mandarin Chinese', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'zf_xiaoni', label: 'Xiaoni (F)', language: 'Mandarin Chinese', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'zf_xiaoxiao', label: 'Xiaoxiao (F)', language: 'Mandarin Chinese', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'zf_xiaoyi', label: 'Xiaoyi (F)', language: 'Mandarin Chinese', gender: 'Female', phonemizerLang: 'en-us' },
  { id: 'zm_yunjian', label: 'Yunjian (M)', language: 'Mandarin Chinese', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'zm_yunxi', label: 'Yunxi (M)', language: 'Mandarin Chinese', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'zm_yunxia', label: 'Yunxia (M)', language: 'Mandarin Chinese', gender: 'Male', phonemizerLang: 'en-us' },
  { id: 'zm_yunyang', label: 'Yunyang (M)', language: 'Mandarin Chinese', gender: 'Male', phonemizerLang: 'en-us' },
] as const;

export const KOKORO_LANGUAGE_GROUPS: readonly KokoroLanguageGroup[] = [
  'English (US)',
  'English (UK)',
  'Japanese',
  'Spanish',
  'French',
  'Hindi',
  'Italian',
  'Portuguese',
  'Mandarin Chinese',
];

export function getKokoroVoiceOption(voiceId: string): KokoroVoiceOption | undefined {
  return KOKORO_VOICES.find((v) => v.id === voiceId);
}
