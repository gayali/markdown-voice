const DEFAULT_ACRONYMS: Record<string, string> = {
  API: 'A P I',
  APIs: 'A P Is',
  JWT: 'J W T',
  JSON: 'jay-son',
  SQL: 'S Q L',
  HTTP: 'H T T P',
  HTTPS: 'H T T P S',
  CLI: 'C L I',
  CPU: 'C P U',
  GPU: 'G P U',
  URL: 'U R L',
  URLs: 'U R Ls',
  UUID: 'U U I D',
  SDK: 'S D K',
  RFC: 'R F C',
  ORM: 'O R M',
  LLM: 'L L M',
  RAG: 'rag',
  WASM: 'waz-um',
  TTL: 'T T L',
  AST: 'A S T',
  TTS: 'T T S',
  CSS: 'C S S',
  HTML: 'H T M L',
  DOM: 'dom',
  ID: 'I D',
  IDs: 'I Ds',
}

/**
 * Deterministic technical-text normalization before TTS synthesis.
 * Converts snake_case, camelCase, kebab identifiers, and common dev acronyms
 * into clearer spoken phrasing without requiring any external API.
 */
export function normalizeTechnicalText(input: string): string {
  if (!input) return ''

  let text = input

  // Convert snake_case identifiers (e.g. user_id -> user id)
  text = text.replace(/\b([a-zA-Z0-9]+)_([a-zA-Z0-9_]+)\b/g, (match) =>
    match.replace(/_/g, ' '),
  )

  // Split camelCase and PascalCase identifiers (e.g. claimNextJob -> claim Next Job)
  // Keep known acronyms intact before splitting
  text = text.replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  text = text.replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')

  // Replace standalone technical acronyms (case-sensitive to avoid mangling normal words)
  text = text.replace(/\b([A-Za-z]{2,5})\b/g, (word) => DEFAULT_ACRONYMS[word] ?? word)

  // Normalize common symbols & punctuation for cleaner prosody
  text = text
    .replace(/—|–/g, ', ')
    .replace(/→/g, ' to ')
    .replace(/≥/g, ' greater than or equal to ')
    .replace(/≤/g, ' less than or equal to ')
    .replace(/\s+/g, ' ')
    .trim()

  return text
}

/**
 * Splits a long spoken string into sentence-sized chunks so native Web Speech API
 * implementations (notably Chrome) do not cut off long utterances.
 */
export function splitIntoSpeechChunks(text: string, maxChars = 220): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  if (trimmed.length <= maxChars) return [trimmed]

  const sentences = trimmed.match(/[^.!?]+[.!?]+|[^.!?]+$/g) ?? [trimmed]
  const chunks: string[] = []
  let current = ''

  for (const rawSentence of sentences) {
    const sentence = rawSentence.trim()
    if (!sentence) continue

    if (current && current.length + 1 + sentence.length > maxChars) {
      chunks.push(current)
      current = ''
    }

    if (sentence.length <= maxChars) {
      current = current ? `${current} ${sentence}` : sentence
    } else {
      // Fall back to word-level wrapping for very long sentences
      const words = sentence.split(/\s+/)
      for (const word of words) {
        if (current && current.length + 1 + word.length > maxChars) {
          chunks.push(current)
          current = word
        } else {
          current = current ? `${current} ${word}` : word
        }
      }
    }
  }

  if (current) chunks.push(current)
  return chunks
}
