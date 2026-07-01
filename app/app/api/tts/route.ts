export const dynamic = "force-dynamic";

import { NextRequest, NextResponse } from 'next/server';

const API_URL = 'https://apps.abacus.ai/v1/chat/completions';

// Map language codes to natural voice instructions
const LANG_VOICE_PROMPT: Record<string, string> = {
  en: 'Speak naturally in English with a clear, warm tone.',
  es: 'Habla de forma natural en español con un tono cálido y claro.',
  fr: 'Parlez naturellement en français avec un ton chaleureux et clair.',
  de: 'Sprechen Sie natürlich auf Deutsch mit einem warmen, klaren Ton.',
  it: 'Parla in modo naturale in italiano con un tono caldo e chiaro.',
  nl: 'Spreek op een natuurlijke manier in het Nederlands met een warme, heldere toon.',
  'pt-BR': 'Fale naturalmente em português brasileiro com um tom caloroso e claro.',
  'pt-PT': 'Fale naturalmente em português europeu com um tom caloroso e claro.',
};

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const text = body?.text;
    const language = body?.language ?? 'en';

    if (!text) {
      return NextResponse.json({ error: 'No text provided' }, { status: 400 });
    }

    // Clean any remaining filler words before sending to TTS
    const { cleanFillers, isOnlyFillers } = await import('@/lib/text-cleanup');
    const cleanedText = cleanFillers(text);
    if (!cleanedText || isOnlyFillers(text)) {
      return NextResponse.json({ text: '', language, method: 'skip' });
    }

    const apiKey = process.env.ABACUSAI_API_KEY;
    if (!apiKey) {
      return NextResponse.json({ text, language, method: 'browser_tts' });
    }

    const voicePrompt = LANG_VOICE_PROMPT[language] || LANG_VOICE_PROMPT['en'];

    const response = await fetch(API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: 'gemini-2.5-flash-preview-tts',
        modalities: ['text', 'audio'],
        audio: { voice: 'nova', format: 'mp3' },
        messages: [
          {
            role: 'system',
            content: `You are a live conference interpreter reading translations aloud. ${voicePrompt} Read the text exactly as provided — do not add, change, or omit any words. Use a natural pace suitable for a live audience.`,
          },
          {
            role: 'user',
            content: cleanedText,
          },
        ],
      }),
    });

    if (!response.ok) {
      console.error('TTS API error:', response.status, await response.text().catch(() => ''));
      // Fall back to browser TTS
      return NextResponse.json({ text, language, method: 'browser_tts' });
    }

    const data = await response.json();
    const audioData = data?.choices?.[0]?.message?.audio?.data;

    if (!audioData) {
      console.error('No audio data in TTS response');
      return NextResponse.json({ text, language, method: 'browser_tts' });
    }

    // Return the base64 audio
    return NextResponse.json({
      audio: audioData,
      format: 'mp3',
      text,
      language,
      method: 'neural_tts',
    });
  } catch (error: any) {
    console.error('TTS error:', error);
    // Fall back to browser TTS on any error
    return NextResponse.json({
      text: (await request.clone().json().catch(() => ({})))?.text || '',
      language: 'en',
      method: 'browser_tts',
    });
  }
}
