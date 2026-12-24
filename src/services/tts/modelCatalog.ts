export interface PiperVoiceMeta {
  id: string
  label: string
  lang: string
  gender: 'female' | 'male' | 'neutral'
  quality: 'low' | 'medium' | 'high'
  approxSizeMb: number
  hfPath: string
  modelCardUrl: string
  licenseNote: string
}

export const PIPER_HF_BASE = 'https://huggingface.co/diffusionstudio/piper-voices/resolve/main'
export const DEFAULT_AI_VOICE = 'en_US-amy-medium'

export const PIPER_VOICE_CATALOG: PiperVoiceMeta[] = [
  {
    id: 'en_US-amy-medium',
    label: 'Amy (US, Female)',
    lang: 'en-US',
    gender: 'female',
    quality: 'medium',
    approxSizeMb: 63.2,
    hfPath: 'en/en_US/amy/medium/en_US-amy-medium.onnx',
    modelCardUrl: 'https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/amy/medium',
    licenseNote: 'Piper model card / Amy voice dataset (via HuggingFace rhasspy/piper-voices)',
  },
  {
    id: 'en_US-lessac-medium',
    label: 'Lessac (US)',
    lang: 'en-US',
    gender: 'neutral',
    quality: 'medium',
    approxSizeMb: 63.2,
    hfPath: 'en/en_US/lessac/medium/en_US-lessac-medium.onnx',
    modelCardUrl: 'https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/lessac/medium',
    licenseNote: 'Piper model card / Lessac voice dataset (via HuggingFace rhasspy/piper-voices)',
  },
  {
    id: 'en_GB-alan-medium',
    label: 'Alan (UK, Male)',
    lang: 'en-GB',
    gender: 'male',
    quality: 'medium',
    approxSizeMb: 63.2,
    hfPath: 'en/en_GB/alan/medium/en_GB-alan-medium.onnx',
    modelCardUrl: 'https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_GB/alan/medium',
    licenseNote: 'Piper model card / Alan voice dataset (via HuggingFace rhasspy/piper-voices)',
  },
  {
    id: 'en_US-ryan-medium',
    label: 'Ryan (US, Male)',
    lang: 'en-US',
    gender: 'male',
    quality: 'medium',
    approxSizeMb: 63.2,
    hfPath: 'en/en_US/ryan/medium/en_US-ryan-medium.onnx',
    modelCardUrl: 'https://huggingface.co/rhasspy/piper-voices/tree/main/en/en_US/ryan/medium',
    licenseNote: 'Piper model card / Ryan voice dataset (via HuggingFace rhasspy/piper-voices)',
  },
]

export const PIPER_PATH_MAP: Record<string, string> = Object.fromEntries(
  PIPER_VOICE_CATALOG.map((voice) => [voice.id, voice.hfPath]),
)

export function getPiperVoiceMeta(voiceId: string): PiperVoiceMeta | undefined {
  return PIPER_VOICE_CATALOG.find((voice) => voice.id === voiceId)
}
