import React, { useState } from 'react';
import { GoogleGenAI, Modality } from '@google/genai';
import { Sparkles, Download, Volume2, Image as ImageIcon, Loader } from 'lucide-react';
import { base64ToUint8Array, decodeAudioData } from '../utils/audioUtils';

const MediaInterface: React.FC = () => {
  const [prompt, setPrompt] = useState('');
  const [generatedImage, setGeneratedImage] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);
  const [mode, setMode] = useState<'IMAGE' | 'AUDIO'>('IMAGE');
  const [aspectRatio, setAspectRatio] = useState('1:1');

  const handleGenerate = async () => {
    if (!prompt) return;
    setIsGenerating(true);
    setGeneratedImage(null);

    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

    try {
      if (mode === 'IMAGE') {
        // Use Imagen for high quality images if possible, or Gemini Pro Image
        // Prompt guidelines suggest generateImages for Imagen models.
        // Let's use `gemini-3-pro-image-preview` via generateContent as suggested for general high quality
        // unless user wants Imagen. Let's stick to the simpler generateContent first as it returns base64 cleanly in parts.
        
        // Wait, prompt says: "Upgrade to gemini-3-pro-image-preview if the user requests high-quality images"
        // And "Call generateImages to generate images with Imagen models"
        // Let's use generateContent with `gemini-2.5-flash-image` for speed and default demo.
        
        const response = await ai.models.generateContent({
          model: 'gemini-2.5-flash-image',
          contents: { parts: [{ text: prompt }] },
          config: {
             imageConfig: { aspectRatio: aspectRatio as any }
          }
        });

        // Extract image
        let foundImage = false;
        if (response.candidates?.[0]?.content?.parts) {
            for (const part of response.candidates[0].content.parts) {
                if (part.inlineData) {
                    const base64 = part.inlineData.data;
                    setGeneratedImage(`data:image/png;base64,${base64}`);
                    foundImage = true;
                    break;
                }
            }
        }
        if (!foundImage) alert("No image generated. The model might have refused the prompt.");

      } else {
        // Text to Speech
        const response = await ai.models.generateContent({
            model: "gemini-2.5-flash-preview-tts",
            contents: [{ parts: [{ text: prompt }] }],
            config: {
              responseModalities: [Modality.AUDIO],
              speechConfig: {
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: 'Kore' },
                  },
              },
            },
          });

          const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
          if (base64Audio) {
             const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
             const audioBuffer = await decodeAudioData(
                 base64ToUint8Array(base64Audio),
                 ctx,
                 24000,
                 1
             );
             const source = ctx.createBufferSource();
             source.buffer = audioBuffer;
             source.connect(ctx.destination);
             source.start();
          }
      }
    } catch (e: any) {
      console.error(e);
      alert(`Generation failed: ${e.message}`);
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <div className="flex flex-col items-center justify-center h-full max-w-4xl mx-auto w-full gap-8">
        
        <div className="flex bg-slate-900 p-1 rounded-xl border border-slate-800">
            <button 
                onClick={() => setMode('IMAGE')}
                className={`px-6 py-2 rounded-lg flex items-center gap-2 transition-all ${mode === 'IMAGE' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
            >
                <ImageIcon size={18} /> Image Gen
            </button>
            <button 
                onClick={() => setMode('AUDIO')}
                className={`px-6 py-2 rounded-lg flex items-center gap-2 transition-all ${mode === 'AUDIO' ? 'bg-indigo-600 text-white shadow-lg' : 'text-slate-400 hover:text-white'}`}
            >
                <Volume2 size={18} /> Text to Speech
            </button>
        </div>

        <div className="w-full max-w-xl bg-slate-900 p-6 rounded-2xl border border-slate-800 shadow-xl space-y-4">
            <div>
                <label className="block text-sm font-medium text-slate-400 mb-2">
                    {mode === 'IMAGE' ? 'Describe the image you want to create' : 'Enter text to speak'}
                </label>
                <textarea 
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 rounded-xl p-3 text-slate-100 focus:ring-2 focus:ring-indigo-500 focus:outline-none resize-none h-32"
                    placeholder={mode === 'IMAGE' ? "A futuristic city on Mars..." : "Hello world, this is Gemini speaking..."}
                />
            </div>

            {mode === 'IMAGE' && (
                <div className="flex gap-4">
                    {['1:1', '16:9', '9:16'].map(ratio => (
                        <button 
                            key={ratio}
                            onClick={() => setAspectRatio(ratio)}
                            className={`px-3 py-1 rounded border text-xs ${aspectRatio === ratio ? 'border-indigo-500 bg-indigo-500/20 text-indigo-300' : 'border-slate-700 text-slate-500'}`}
                        >
                            {ratio}
                        </button>
                    ))}
                </div>
            )}

            <button 
                onClick={handleGenerate}
                disabled={isGenerating || !prompt}
                className="w-full bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white font-bold py-3 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-50 disabled:cursor-not-allowed"
            >
                {isGenerating ? <Loader size={20} className="animate-spin" /> : <Sparkles size={20} />}
                Generate {mode === 'IMAGE' ? 'Artwork' : 'Audio'}
            </button>
        </div>

        {generatedImage && mode === 'IMAGE' && (
            <div className="relative group animate-in fade-in zoom-in duration-500">
                <img src={generatedImage} alt="Generated" className="rounded-2xl shadow-2xl max-h-[400px] border border-slate-700" />
                <a 
                    href={generatedImage} 
                    download={`gemini-${Date.now()}.png`}
                    className="absolute top-4 right-4 bg-black/50 hover:bg-black/70 backdrop-blur text-white p-2 rounded-lg opacity-0 group-hover:opacity-100 transition-opacity"
                >
                    <Download size={20} />
                </a>
            </div>
        )}
    </div>
  );
};

export default MediaInterface;