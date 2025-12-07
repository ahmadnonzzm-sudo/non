import React, { useState, useRef, useEffect, useCallback } from 'react';
import { GoogleGenAI, LiveServerMessage, Modality } from '@google/genai';
import { Camera, Mic, MicOff, Video, VideoOff, Play, Square, Settings2 } from 'lucide-react';
import { createBlob, decodeAudioData, base64ToUint8Array, blobToBase64 } from '../utils/audioUtils';
import AudioVisualizer from './AudioVisualizer';
import { VOICES } from '../types';

const LiveInterface: React.FC = () => {
  const [isConnected, setIsConnected] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isVideoEnabled, setIsVideoEnabled] = useState(false);
  const [voice, setVoice] = useState('Zephyr');
  const [logs, setLogs] = useState<string[]>([]);
  
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  
  // Audio Contexts
  const inputContextRef = useRef<AudioContext | null>(null);
  const outputContextRef = useRef<AudioContext | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  
  // Session & Processing
  const sessionPromiseRef = useRef<Promise<any> | null>(null);
  const videoIntervalRef = useRef<number | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const sourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const addLog = (msg: string) => setLogs(prev => [...prev.slice(-4), msg]);

  const stopAudio = useCallback(() => {
    if (inputContextRef.current) {
      inputContextRef.current.close();
      inputContextRef.current = null;
    }
    if (outputContextRef.current) {
      outputContextRef.current.close();
      outputContextRef.current = null;
    }
    if (videoIntervalRef.current) {
      clearInterval(videoIntervalRef.current);
      videoIntervalRef.current = null;
    }
    sourcesRef.current.forEach(source => source.stop());
    sourcesRef.current.clear();
    nextStartTimeRef.current = 0;
  }, []);

  const handleDisconnect = useCallback(async () => {
    if (sessionPromiseRef.current) {
        const session = await sessionPromiseRef.current;
        session.close();
    }
    stopAudio();
    setIsConnected(false);
    addLog('Disconnected');
  }, [stopAudio]);

  const handleConnect = async () => {
    try {
      addLog('Initializing connection...');
      const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
      
      // Setup Audio Contexts
      inputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 16000 });
      outputContextRef.current = new (window.AudioContext || (window as any).webkitAudioContext)({ sampleRate: 24000 });
      
      // Setup Analyser for visualization
      const analyser = outputContextRef.current.createAnalyser();
      analyser.fftSize = 256;
      analyserRef.current = analyser;
      const outputGain = outputContextRef.current.createGain();
      outputGain.connect(analyser);
      analyser.connect(outputContextRef.current.destination);

      // Get User Media
      const stream = await navigator.mediaDevices.getUserMedia({ 
        audio: true, 
        video: { width: 640, height: 480 } 
      });

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }

      const config = {
        model: 'gemini-2.5-flash-native-audio-preview-09-2025',
        callbacks: {
          onopen: () => {
            addLog('Session Connected');
            setIsConnected(true);

            // Audio Input Setup
            if (!inputContextRef.current) return;
            const source = inputContextRef.current.createMediaStreamSource(stream);
            const scriptProcessor = inputContextRef.current.createScriptProcessor(4096, 1, 1);
            
            scriptProcessor.onaudioprocess = (e) => {
              if (isMuted) return; // Simple software mute
              const inputData = e.inputBuffer.getChannelData(0);
              const pcmBlob = createBlob(inputData);
              sessionPromiseRef.current?.then(session => {
                session.sendRealtimeInput({ media: pcmBlob });
              });
            };

            source.connect(scriptProcessor);
            scriptProcessor.connect(inputContextRef.current.destination);
          },
          onmessage: async (message: LiveServerMessage) => {
             // Handle Audio Output
             const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
             if (base64Audio && outputContextRef.current) {
                const ctx = outputContextRef.current;
                nextStartTimeRef.current = Math.max(nextStartTimeRef.current, ctx.currentTime);
                
                const audioBuffer = await decodeAudioData(
                  base64ToUint8Array(base64Audio),
                  ctx,
                  24000,
                  1
                );
                
                const source = ctx.createBufferSource();
                source.buffer = audioBuffer;
                source.connect(outputGain); // Connect to gain/analyser
                
                source.addEventListener('ended', () => {
                  sourcesRef.current.delete(source);
                });
                
                source.start(nextStartTimeRef.current);
                nextStartTimeRef.current += audioBuffer.duration;
                sourcesRef.current.add(source);
             }

             // Handle Interruptions
             if (message.serverContent?.interrupted) {
               addLog('Model interrupted');
               sourcesRef.current.forEach(s => s.stop());
               sourcesRef.current.clear();
               nextStartTimeRef.current = 0;
             }
          },
          onclose: () => {
            addLog('Session Closed');
            setIsConnected(false);
          },
          onerror: (e: any) => {
            addLog(`Error: ${e.message || 'Unknown error'}`);
          }
        },
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } }
          },
          systemInstruction: "You are a helpful, witty AI assistant. Keep responses concise and engaging."
        }
      };

      sessionPromiseRef.current = ai.live.connect(config);

    } catch (err: any) {
      console.error(err);
      addLog(`Connection Failed: ${err.message}`);
      setIsConnected(false);
    }
  };

  // Video Streaming Loop
  useEffect(() => {
    if (isConnected && isVideoEnabled && videoRef.current && canvasRef.current) {
      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      const video = videoRef.current;

      videoIntervalRef.current = window.setInterval(() => {
        if (!ctx || !video.videoWidth) return;
        
        canvas.width = video.videoWidth * 0.5; // Scale down for performance
        canvas.height = video.videoHeight * 0.5;
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        
        canvas.toBlob(async (blob) => {
          if (blob) {
            const base64Data = await blobToBase64(blob);
            sessionPromiseRef.current?.then(session => {
              session.sendRealtimeInput({
                media: { data: base64Data, mimeType: 'image/jpeg' }
              });
            });
          }
        }, 'image/jpeg', 0.6);
      }, 1000 / 2); // 2 FPS is usually sufficient for context, avoids saturating bandwidth

    } else if (videoIntervalRef.current) {
      clearInterval(videoIntervalRef.current);
    }

    return () => {
      if (videoIntervalRef.current) clearInterval(videoIntervalRef.current);
    };
  }, [isConnected, isVideoEnabled]);

  return (
    <div className="flex flex-col h-full gap-4 p-4 max-w-4xl mx-auto w-full">
      <div className="flex justify-between items-center mb-4">
        <h2 className="text-2xl font-bold bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
          Live Omni-Modal Interface
        </h2>
        <div className="flex gap-2 items-center">
            <span className={`h-3 w-3 rounded-full ${isConnected ? 'bg-green-500 animate-pulse' : 'bg-red-500'}`} />
            <span className="text-sm font-medium text-slate-400">{isConnected ? 'LIVE' : 'OFFLINE'}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 min-h-0">
        {/* Video Preview Area */}
        <div className="relative rounded-2xl overflow-hidden bg-slate-900 border border-slate-800 aspect-video md:aspect-auto">
          <video 
            ref={videoRef} 
            className={`w-full h-full object-cover ${!isVideoEnabled && 'opacity-50 grayscale'}`} 
            muted 
            playsInline 
            autoPlay
          />
          {/* Hidden Canvas for processing */}
          <canvas ref={canvasRef} className="hidden" />
          
          <div className="absolute bottom-4 left-4 right-4 flex justify-center gap-4">
             <button 
               onClick={() => setIsVideoEnabled(!isVideoEnabled)}
               className={`p-3 rounded-full backdrop-blur-md transition-colors ${isVideoEnabled ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-red-500/20 text-red-400'}`}
             >
                {isVideoEnabled ? <Video size={20} /> : <VideoOff size={20} />}
             </button>
             <button 
                onClick={() => setIsMuted(!isMuted)}
                className={`p-3 rounded-full backdrop-blur-md transition-colors ${!isMuted ? 'bg-white/10 hover:bg-white/20 text-white' : 'bg-red-500/20 text-red-400'}`}
             >
                {isMuted ? <MicOff size={20} /> : <Mic size={20} />}
             </button>
          </div>
        </div>

        {/* Audio Viz & Controls */}
        <div className="flex flex-col gap-4">
           <div className="flex-1 bg-slate-900 rounded-2xl border border-slate-800 p-4 relative overflow-hidden">
              <div className="absolute inset-0 flex items-center justify-center opacity-10 pointer-events-none">
                 <Settings2 size={120} />
              </div>
              <AudioVisualizer analyser={analyserRef.current} isActive={isConnected} color="#22d3ee" />
           </div>
           
           <div className="bg-slate-900/50 rounded-xl p-4 border border-slate-800">
             <label className="text-xs font-semibold text-slate-500 uppercase tracking-wider mb-2 block">Voice Persona</label>
             <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-thin">
                {VOICES.map(v => (
                  <button
                    key={v}
                    onClick={() => setVoice(v)}
                    disabled={isConnected}
                    className={`px-3 py-1.5 rounded-lg text-sm font-medium transition-all ${voice === v ? 'bg-cyan-500 text-slate-950 shadow-lg shadow-cyan-500/20' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                  >
                    {v}
                  </button>
                ))}
             </div>
           </div>
        </div>
      </div>

      {/* Control Bar */}
      <div className="flex items-center gap-4 bg-slate-900 p-4 rounded-2xl border border-slate-800 shadow-xl">
         {!isConnected ? (
           <button 
             onClick={handleConnect}
             className="flex-1 bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold py-3 px-6 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95"
           >
             <Play size={20} fill="currentColor" /> Start Live Session
           </button>
         ) : (
           <button 
             onClick={handleDisconnect}
             className="flex-1 bg-red-500 hover:bg-red-400 text-white font-bold py-3 px-6 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95"
           >
             <Square size={20} fill="currentColor" /> End Session
           </button>
         )}
      </div>
      
      {/* Logs Overlay */}
      <div className="absolute top-20 right-8 pointer-events-none flex flex-col items-end gap-1 opacity-70">
        {logs.map((log, i) => (
          <div key={i} className="bg-black/60 backdrop-blur text-xs px-2 py-1 rounded text-cyan-200">
            {log}
          </div>
        ))}
      </div>
    </div>
  );
};

export default LiveInterface;