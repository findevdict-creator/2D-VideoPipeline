/**
 * The languages a video's narration can also be spoken in, next to the one it was written
 * in. Each is one Kokoro can speak. The code is the one YouTube uses for an audio track.
 */
export interface Language {
  code: string;
  name: string;
  /** Kokoro's letter for the language. */
  kokoro: string;
  /** Kokoro's voices for it, the default first. */
  voices: string[];
  /** Written without spaces between words, so lines are measured and cut by character. */
  unspaced?: boolean;
  /** What Kokoro needs beyond its standard setup to speak it. */
  needs?: string;
}

export const LANGUAGES: Language[] = [
  { code: "hi", name: "Hindi", kokoro: "h", voices: ["hf_alpha", "hf_beta", "hm_omega", "hm_psi"] },
  { code: "es", name: "Spanish", kokoro: "e", voices: ["ef_dora", "em_alex", "em_santa"] },
  { code: "fr", name: "French", kokoro: "f", voices: ["ff_siwis"] },
  { code: "it", name: "Italian", kokoro: "i", voices: ["if_sara", "im_nicola"] },
  { code: "pt", name: "Portuguese (Brazil)", kokoro: "p", voices: ["pf_dora", "pm_alex", "pm_santa"] },
  { code: "ja", name: "Japanese", kokoro: "j", voices: ["jf_alpha", "jf_gongitsune", "jf_nezumi", "jf_tebukuro", "jm_kumo"], unspaced: true, needs: "npm run setup:languages" },
  { code: "zh", name: "Chinese (Mandarin)", kokoro: "z", voices: ["zf_xiaoxiao", "zf_xiaobei", "zf_xiaoni", "zf_xiaoyi", "zm_yunxi", "zm_yunjian", "zm_yunxia", "zm_yunyang"], unspaced: true, needs: "npm run setup:languages" },
];

export const LANGUAGE_CODES = LANGUAGES.map((l) => l.code) as [string, ...string[]];

export function getLanguage(code: string): Language {
  const c = code.trim().toLowerCase();
  const found = LANGUAGES.find((l) => l.code === c || l.name.toLowerCase() === c || l.name.toLowerCase().startsWith(`${c} `));
  if (!found) throw new Error(`"${code}" is not a language the studio can narrate in. The languages are: ${LANGUAGES.map((l) => `${l.code} (${l.name})`).join(", ")}.`);
  return found;
}
