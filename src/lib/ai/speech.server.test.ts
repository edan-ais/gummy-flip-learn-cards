import { describe, expect, it, vi } from 'vitest';
const mock = vi.hoisted(() => ({ speech: vi.fn(), transcribe: vi.fn() }));
vi.mock('@lovable.dev/ai-gateway', () => ({ generateSpeech: mock.speech, transcribeAudio: mock.transcribe, streamResponse: vi.fn(), GatewayError: class extends Error {} }));
import { speech, transcribe } from './gateway.server';
describe('approved Lamby narrator', () => {
  it('uses voice C and returns complete audio, with no deadline or manual credentials', async () => {
    mock.speech.mockResolvedValue({ arrayBuffer: async () => new Uint8Array([82,73,70,70]).buffer });
    expect(await speech('Ice is solid water.')).toEqual(new Uint8Array([82,73,70,70]));
    expect(mock.speech).toHaveBeenCalledWith({ model: 'google/gemini-3.8-flash-lite-tts', contents: [{ role: 'user', parts: [{ text: 'Ice is solid water.' }] }], generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Kore' } } } }, stream_format: 'audio' });
  });
  it('does not send empty recordings for paid transcription', async () => {
    await expect(transcribe(new Uint8Array(100), 'audio/webm')).rejects.toThrow('record again');
    expect(mock.transcribe).not.toHaveBeenCalled();
  });
});
