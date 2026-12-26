import { generateLlmCompletion, hasConfiguredLlm } from './llmProvider.js';

const ABUSIVE_PATTERN =
  /\b(fuck\w*|shit\w*|bitch\w*|asshole\w*|bastard\w*|cunt\w*|dickhead\w*|motherfucker\w*|slut\w*|whore\w*|chutiya\w*|madarchod\w*|behenchod\w*|bhosd\w*|harami\w*|kamina\w*|randi\w*|gandu\w*)\b/i;

const HATE_PATTERN =
  /\b(nigger\w*|faggot\w*|kike\w*|chink\w*|paki\w*|terrorist\w*|subhuman\w*|go back to your country)\b/i;

const THREAT_PATTERN =
  /\b(kill|murder|shoot|stab|bomb|assassinate|lynch|behead|burn alive|attack)\b.*\b(you|him|her|them|umpire|referee|player|batter|bowler|team|stadium|fans?|india|zealand)\b|\b(go die|kys|kill yourself|hope .* dies?)\b/i;

export function runDeterministicModeration(text) {
  const clean = String(text || '').trim();
  if (!clean) {
    return { allowed: false, reason: 'Message cannot be empty' };
  }
  if (ABUSIVE_PATTERN.test(clean)) {
    return {
      allowed: false,
      reason: 'Message blocked: abusive or profane language is not allowed',
    };
  }
  if (HATE_PATTERN.test(clean)) {
    return {
      allowed: false,
      reason: 'Message blocked: hate speech or slurs are not allowed',
    };
  }
  if (THREAT_PATTERN.test(clean)) {
    return {
      allowed: false,
      reason: 'Message blocked: violent threats are not allowed',
    };
  }
  return { allowed: true, reason: null };
}

/**
 * Two-layer fan chat moderation:
 * 1) Instant deterministic regex filter for profanity, slurs, and explicit threats.
 * 2) Optional LLM classification to catch subtle abuse while allowing cricket banter.
 */
export async function moderateChatMessage(text) {
  const fastResult = runDeterministicModeration(text);
  if (!fastResult.allowed) {
    return fastResult;
  }

  if (!hasConfiguredLlm()) {
    return { allowed: true, reason: null };
  }

  const completion = await generateLlmCompletion({
    systemPrompt:
      'You are a strict live-sports chat moderator. Allow normal cricket banter, rivalry, excitement, and mild sports frustration ("terrible shot", "umpire that was close!"). Block slurs, hate speech, sexual harassment, doxxing, or threats of violence against anyone (players, umpires, fans). Respond ONLY with JSON: {"allow": boolean, "reason": string}.',
    userPrompt: `Classify this fan chat message:\n${JSON.stringify(text)}`,
    temperature: 0,
    maxOutputTokens: 90,
    jsonMode: true,
  });

  if (!completion) {
    return { allowed: true, reason: null };
  }

  try {
    const parsed = JSON.parse(completion.text);
    if (parsed && parsed.allow === false) {
      return {
        allowed: false,
        reason:
          typeof parsed.reason === 'string' && parsed.reason.trim()
            ? parsed.reason.trim()
            : 'Message blocked by chat moderation',
      };
    }
  } catch {
    // Ignore malformed moderation JSON and trust Layer 1
  }

  return { allowed: true, reason: null };
}
