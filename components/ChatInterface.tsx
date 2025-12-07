import React, { useState, useRef, useEffect } from 'react';
import { GoogleGenAI, GenerateContentResponse, Chat } from '@google/genai';
import { Send, Image as ImageIcon, Loader2, Bot, User, Trash2 } from 'lucide-react';
import { ChatMessage, MessageRole } from '../types';

const ChatInterface: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<{data: string, mimeType: string} | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  
  // Chat session ref to maintain history
  const chatSessionRef = useRef<Chat | null>(null);

  const initChat = () => {
    const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
    chatSessionRef.current = ai.chats.create({
      model: 'gemini-2.5-flash',
      config: {
        systemInstruction: "You are a helpful and knowledgeable AI assistant. You can analyze images and text.",
      }
    });
  };

  useEffect(() => {
    initChat();
  }, []);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleImageSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (evt) => {
        const result = evt.target?.result as string;
        // Extract base64
        const base64 = result.split(',')[1];
        setSelectedImage({ data: base64, mimeType: file.type });
      };
      reader.readAsDataURL(file);
    }
  };

  const handleSend = async () => {
    if ((!input.trim() && !selectedImage) || isLoading) return;

    const newMessage: ChatMessage = {
      id: Date.now().toString(),
      role: MessageRole.USER,
      text: input,
      timestamp: Date.now(),
      image: selectedImage ? `data:${selectedImage.mimeType};base64,${selectedImage.data}` : undefined
    };

    setMessages(prev => [...prev, newMessage]);
    setInput('');
    setIsLoading(true);

    try {
      if (!chatSessionRef.current) initChat();

      let text = "";
      const assistantMsgId = (Date.now() + 1).toString();
      
      // Optimistic update for stream
      setMessages(prev => [...prev, {
        id: assistantMsgId,
        role: MessageRole.MODEL,
        text: '',
        timestamp: Date.now()
      }]);

      let streamResult;

      // Decide whether to use chat (text only history) or generateContent (multimodal one-off usually, but can be part of chat if managed manually)
      // The SDK's chat.sendMessage does not support inlineData (images) directly in history easily in all versions, 
      // but let's try standard chat for text-only, and if image is present, we might need a fresh generateContent or assume Chat supports it if using recent models.
      // Correction: Gemini API Chat supports history, but mixing images in standard chat methods can be tricky depending on SDK version.
      // Safest bet for this demo: If image is present, treat as a single turn or use generateContentStream.
      // However, for best UX, we will assume text-only for 'chat' session and reset if image is sent? 
      // Actually, standard sendMessage accepts parts.
      
      if (selectedImage) {
        // If image is present, we send it to the chat session
        // Note: SDK types might be strict. If types fail, we fallback to generateContent.
        // But let's try to just send the text first if no image, or parts if image.
        // The prompt says: "chat.sendMessageStream only accepts the message parameter, do not use contents."
        // This implies Chat helper might be text-centric. 
        // Let's use `generateContentStream` if image is involved for simplicity, effectively bypassing history for that turn, 
        // or attempt to maintain history manually. 
        // To be safe and compliant with the prompt guidelines: 
        
        const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });
        const result = await ai.models.generateContentStream({
            model: 'gemini-2.5-flash',
            contents: [
                ...messages.filter(m => !m.image).map(m => ({
                    role: m.role,
                    parts: [{ text: m.text }]
                })),
                {
                    role: 'user',
                    parts: [
                        { text: input },
                        { inlineData: { mimeType: selectedImage.mimeType, data: selectedImage.data } }
                    ]
                }
            ]
        });
        streamResult = result;
      } else {
        streamResult = await chatSessionRef.current!.sendMessageStream({ message: input });
      }

      for await (const chunk of streamResult) {
        const chunkText = (chunk as GenerateContentResponse).text;
        if (chunkText) {
          text += chunkText;
          setMessages(prev => prev.map(msg => 
            msg.id === assistantMsgId ? { ...msg, text: text } : msg
          ));
        }
      }

    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, {
        id: Date.now().toString(),
        role: MessageRole.MODEL,
        text: "Sorry, I encountered an error processing your request.",
        timestamp: Date.now(),
        isError: true
      }]);
    } finally {
      setIsLoading(false);
      setSelectedImage(null);
    }
  };

  return (
    <div className="flex flex-col h-full max-w-4xl mx-auto w-full bg-slate-900 rounded-2xl border border-slate-800 shadow-2xl overflow-hidden">
      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {messages.length === 0 && (
            <div className="h-full flex flex-col items-center justify-center text-slate-500 opacity-50">
                <Bot size={64} className="mb-4" />
                <p>Start a conversation with Gemini</p>
            </div>
        )}
        {messages.map((msg) => (
          <div key={msg.id} className={`flex gap-3 ${msg.role === MessageRole.USER ? 'flex-row-reverse' : ''}`}>
            <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${msg.role === MessageRole.USER ? 'bg-cyan-600' : 'bg-indigo-600'}`}>
              {msg.role === MessageRole.USER ? <User size={16} /> : <Bot size={16} />}
            </div>
            <div className={`max-w-[80%] rounded-2xl p-3 ${msg.role === MessageRole.USER ? 'bg-cyan-900/30 text-cyan-50' : 'bg-slate-800 text-slate-200'} ${msg.isError ? 'border border-red-500/50 bg-red-900/20' : ''}`}>
              {msg.image && (
                <img src={msg.image} alt="Upload" className="max-w-xs rounded-lg mb-2 border border-white/10" />
              )}
              <div className="whitespace-pre-wrap leading-relaxed text-sm">
                  {msg.text}
              </div>
            </div>
          </div>
        ))}
        <div ref={messagesEndRef} />
      </div>

      {/* Input Area */}
      <div className="p-4 bg-slate-950 border-t border-slate-800">
        <div className="flex gap-2 items-end bg-slate-900 p-2 rounded-xl border border-slate-800 focus-within:border-cyan-500/50 transition-colors">
          <label className="p-2 text-slate-400 hover:text-cyan-400 cursor-pointer transition-colors relative">
            <input type="file" accept="image/*" className="hidden" onChange={handleImageSelect} />
            <ImageIcon size={20} />
            {selectedImage && <span className="absolute top-1 right-1 w-2 h-2 bg-green-500 rounded-full animate-pulse" />}
          </label>
          
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleSend();
                }
            }}
            placeholder={selectedImage ? "Ask about this image..." : "Type a message..."}
            className="flex-1 bg-transparent border-none focus:ring-0 text-slate-200 resize-none max-h-32 py-2 text-sm custom-scrollbar"
            rows={1}
            disabled={isLoading}
          />
          
          <button 
            onClick={handleSend} 
            disabled={isLoading || (!input.trim() && !selectedImage)}
            className="p-2 bg-cyan-600 hover:bg-cyan-500 disabled:bg-slate-800 disabled:text-slate-600 text-white rounded-lg transition-all"
          >
            {isLoading ? <Loader2 size={20} className="animate-spin" /> : <Send size={20} />}
          </button>
        </div>
        {selectedImage && (
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-400 bg-slate-900/50 p-2 rounded-lg inline-flex">
                <span>Image attached</span>
                <button onClick={() => setSelectedImage(null)} className="text-red-400 hover:text-red-300"><Trash2 size={12}/></button>
            </div>
        )}
      </div>
    </div>
  );
};

export default ChatInterface;