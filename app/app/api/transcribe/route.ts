export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from 'next/server';

const API_URL = 'https://apps.abacus.ai/v1/chat/completions';

// Map code to full language name
const LANG_NAMES: Record<string, string> = {
  en: 'English', es: 'Spanish', fr: 'French',
  de: 'German', it: 'Italian', nl: 'Dutch',
  'pt-BR': 'Brazilian Portuguese', 'pt-PT': 'European Portuguese',
};

// POST: Transcribe audio (admin only)
export async function POST(request: NextRequest) {
  try {
    const { requireAuth } = await import('@/lib/auth-guard');
    const denied = await requireAuth();
    if (denied) return denied;
    const body = await request.json();
    const audioBase64 = body?.audio;
    const mimeType = body?.mimeType ?? 'audio/webm';
    const sourceLanguage = body?.sourceLanguage ?? 'en';
    const langName = LANG_NAMES[sourceLanguage] ?? 'English';

    if (!audioBase64) {
      return NextResponse.json({ error: 'No audio data provided' }, { status: 400 });
    }

    const apiKey = process.env.ABACUSAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ error: 'API key not configured' }, { status: 500 });
    }

    const audioFormat = mimeType.includes('webm') ? 'webm' : mimeType.includes('mp4') ? 'mp4' : 'wav';

    console.log(`[Transcribe] Received ${(audioBase64.length / 1024).toFixed(1)}KB of ${audioFormat} audio, lang=${langName}`);

    // Try gpt-audio-1.5 first (best quality audio model)
    const result = await transcribeWithModel(
      apiKey, audioBase64, audioFormat, langName, 'gpt-audio-1.5'
    );
    console.log(`[Transcribe] Result: ${result.error ? 'ERROR: ' + result.error : `"${(result.transcript ?? '').slice(0, 80)}..."`}`);

    if (result.error) {
      // Fallback to gemini
      console.warn('gpt-audio-1.5 failed, falling back to gemini:', result.error);
      const fallback = await transcribeWithModel(
        apiKey, audioBase64, audioFormat, langName, 'gemini-2.5-flash'
      );
      return NextResponse.json({ transcript: fallback.transcript ?? '' });
    }

    return NextResponse.json({ transcript: result.transcript ?? '' });
  } catch (error: any) {
    console.error('Transcription error:', error);
    return NextResponse.json({ error: error?.message ?? 'Transcription failed' }, { status: 500 });
  }
}

async function transcribeWithModel(
  apiKey: string,
  audioBase64: string,
  audioFormat: string,
  langName: string,
  model: string
): Promise<{ transcript?: string; error?: string }> {
  try {
    // Build messages based on model type
    const isGptAudio = model.startsWith('gpt-audio');
    
    const systemContent = `You are a verbatim speech transcription tool. Language: ${langName}. Rules:\n1. Output ONLY the exact words spoken — every single word, in order.\n2. Do NOT paraphrase, summarize, reword, add, remove, or repeat any words.\n3. Do NOT add quotes around the text.\n4. If there is silence or unintelligible noise, output only: SILENCE\n5. Output the transcription once. Never repeat it.`;

    const userContent = 'Transcribe this audio clip verbatim.';

    const messages: any[] = isGptAudio
      ? [
          { role: 'system', content: systemContent },
          {
            role: 'user',
            content: [
              { type: 'input_audio', input_audio: { data: audioBase64, format: audioFormat } },
              { type: 'text', text: userContent },
            ],
          },
        ]
      : [
          {
            role: 'user',
            content: [
              { type: 'input_audio', input_audio: { data: audioBase64, format: audioFormat } },
              { type: 'text', text: `${systemContent}\n\n${userContent}` },
            ],
          },
        ];

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        messages,
        max_tokens: 1000,
        temperature: 0,
      }),
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => 'Unknown error');
      console.error(`Transcription API error (${model}):`, response.status, errText);
      return { error: `API ${response.status}: ${errText}` };
    }

    const data = await response.json();
    let transcript = data?.choices?.[0]?.message?.content?.trim() ?? '';

    // Remove quotes the model might add
    transcript = transcript.replace(/^"+|"+$/g, '').trim();

    // Filter out silence markers
    if (transcript === 'SILENCE' || transcript.length < 2) {
      return { transcript: '' };
    }

    // Clean filler words (uhm, ahm, etc.) that cause TTS issues
    const { cleanFillers, isOnlyFillers } = await import('@/lib/text-cleanup');
    if (isOnlyFillers(transcript)) {
      console.log('[Transcribe] Transcript was only filler sounds, discarding');
      return { transcript: '' };
    }
    transcript = cleanFillers(transcript);

    // Detect and reject hallucination loops (same phrase repeated many times)
    const words = transcript.split(/\s+/);
    if (words.length > 20) {
      const firstFew = words.slice(0, 5).join(' ');
      const occurrences = transcript.split(firstFew).length - 1;
      if (occurrences > 3) {
        console.warn('Detected hallucination loop, rejecting transcript');
        return { transcript: '' };
      }
    }

    return { transcript };
  } catch (err: any) {
    return { error: err?.message ?? 'Unknown error' };
  }
}