import { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { Phone, Video, Info, Paperclip, Mic, Smile, Send, Image as ImageIcon, Sparkles, StopCircle, X } from 'lucide-react';
import { cn } from '../lib/utils';
import { motion, AnimatePresence } from 'motion/react';
import { GoogleGenAI, Type, Modality } from '@google/genai';
import Markdown from 'react-markdown';
import '../types';

interface AIChatAreaProps {
  user: User;
  onToggleContext: () => void;
}

interface Message {
  id: string;
  senderId: string;
  text: string;
  type: 'text' | 'image' | 'video' | 'audio';
  mediaUrl?: string;
  isAi: boolean;
  groundingUrls?: string[];
}

export function AIChatArea({ user, onToggleContext }: AIChatAreaProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      senderId: 'ai',
      text: 'Hello! I am your Assistant. I can chat, search the web, generate images, and even create videos. How can I help you today?',
      type: 'text',
      isAi: true
    }
  ]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [generationMode, setGenerationMode] = useState<'text' | 'image' | 'video'>('text');
  const [imageSize, setImageSize] = useState<'1K' | '2K' | '4K'>('1K');
  const [imageModel, setImageModel] = useState<'gemini-3-pro-image-preview' | 'gemini-3.1-flash-image-preview'>('gemini-3-pro-image-preview');
  const [selectedImage, setSelectedImage] = useState<{ url: string, data: string, mimeType: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const aiRef = useRef<GoogleGenAI | null>(null);
  const sessionRef = useRef<any>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    aiRef.current = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    return () => {
      if (sessionRef.current) {
        sessionRef.current.close();
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
      }
    };
  }, []);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isTyping]);

  const addMessage = (msg: Omit<Message, 'id'>) => {
    setMessages(prev => [...prev, { ...msg, id: Date.now().toString() }]);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      const result = event.target?.result as string;
      const base64Data = result.split(',')[1];
      setSelectedImage({
        url: result,
        data: base64Data,
        mimeType: file.type
      });
    };
    reader.readAsDataURL(file);
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if ((!inputText.trim() && !selectedImage) || !aiRef.current) return;

    const userText = inputText;
    const currentImage = selectedImage;
    setInputText('');
    setSelectedImage(null);
    
    if (currentImage) {
      addMessage({ senderId: user.uid, text: userText, type: 'image', mediaUrl: currentImage.url, isAi: false });
    } else {
      addMessage({ senderId: user.uid, text: userText, type: 'text', isAi: false });
    }
    
    setIsTyping(true);

    try {
      if (generationMode === 'text') {
        const contents: any = { parts: [] };
        if (currentImage) {
          contents.parts.push({
            inlineData: {
              data: currentImage.data,
              mimeType: currentImage.mimeType
            }
          });
        }
        if (userText) {
          contents.parts.push({ text: userText });
        }

        const response = await aiRef.current.models.generateContent({
          model: 'gemini-3-flash-preview',
          contents: contents,
          config: {
            tools: [{ googleSearch: {} }]
          }
        });
        
        const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
        const urls = chunks?.map((c: any) => c.web?.uri).filter(Boolean) || [];

        addMessage({
          senderId: 'ai',
          text: response.text || 'I could not generate a response.',
          type: 'text',
          isAi: true,
          groundingUrls: urls
        });
      } else if (generationMode === 'image') {
        if (window.aistudio && !await window.aistudio.hasSelectedApiKey()) {
          await window.aistudio.openSelectKey();
          aiRef.current = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        }

        const contents: any = { parts: [] };
        if (currentImage) {
          contents.parts.push({
            inlineData: {
              data: currentImage.data,
              mimeType: currentImage.mimeType
            }
          });
        }
        if (userText) {
          contents.parts.push({ text: userText });
        }

        const response = await aiRef.current.models.generateContent({
          model: imageModel,
          contents: contents,
          config: {
            imageConfig: {
              aspectRatio: "1:1",
              imageSize: imageSize
            }
          }
        });

        let imageUrl = '';
        for (const part of response.candidates?.[0]?.content?.parts || []) {
          if (part.inlineData) {
            imageUrl = `data:${part.inlineData.mimeType};base64,${part.inlineData.data}`;
            break;
          }
        }

        addMessage({
          senderId: 'ai',
          text: `Generated image for: "${userText}"`,
          type: 'image',
          mediaUrl: imageUrl,
          isAi: true
        });
      } else if (generationMode === 'video') {
        if (window.aistudio && !await window.aistudio.hasSelectedApiKey()) {
          await window.aistudio.openSelectKey();
          aiRef.current = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        }

        addMessage({
          senderId: 'ai',
          text: `Generating video for: "${userText}". This may take a few minutes...`,
          type: 'text',
          isAi: true
        });

        const videoConfig: any = {
          model: 'veo-3.1-fast-generate-preview',
          config: {
            numberOfVideos: 1,
            resolution: '1080p',
            aspectRatio: '16:9'
          }
        };

        if (userText) {
          videoConfig.prompt = userText;
        }

        if (currentImage) {
          videoConfig.image = {
            imageBytes: currentImage.data,
            mimeType: currentImage.mimeType
          };
        }

        let operation = await aiRef.current.models.generateVideos(videoConfig);

        while (!operation.done) {
          await new Promise(resolve => setTimeout(resolve, 10000));
          operation = await aiRef.current.operations.getVideosOperation({ operation });
        }

        const downloadLink = operation.response?.generatedVideos?.[0]?.video?.uri;
        
        if (downloadLink) {
          addMessage({
            senderId: 'ai',
            text: `Video generated for: "${userText}"`,
            type: 'video',
            mediaUrl: downloadLink,
            isAi: true
          });
        } else {
          addMessage({
            senderId: 'ai',
            text: `Failed to generate video.`,
            type: 'text',
            isAi: true
          });
        }
      }
    } catch (error: any) {
      console.error(error);
      addMessage({
        senderId: 'ai',
        text: `Error: ${error.message || 'Something went wrong.'}`,
        type: 'text',
        isAi: true
      });
    } finally {
      setIsTyping(false);
    }
  };

  const toggleRecording = async () => {
    if (isRecording) {
      setIsRecording(false);
      if (sessionRef.current) {
        sessionRef.current.close();
        sessionRef.current = null;
      }
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach(track => track.stop());
        mediaStreamRef.current = null;
      }
      if (audioContextRef.current) {
        audioContextRef.current.close();
        audioContextRef.current = null;
      }
      addMessage({
        senderId: 'ai',
        text: 'Voice session ended.',
        type: 'text',
        isAi: true
      });
      return;
    }
    
    setIsRecording(true);
    addMessage({
      senderId: 'ai',
      text: 'Starting voice session... Speak now.',
      type: 'text',
      isAi: true
    });

    try {
      if (!aiRef.current) {
        aiRef.current = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      }

      audioContextRef.current = new window.AudioContext({ sampleRate: 16000 });
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      
      const source = audioContextRef.current.createMediaStreamSource(stream);
      const processor = audioContextRef.current.createScriptProcessor(4096, 1, 1);
      
      source.connect(processor);
      processor.connect(audioContextRef.current.destination);

      let sessionPromise = aiRef.current.live.connect({
        model: "gemini-2.5-flash-native-audio-preview-09-2025",
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName: "Zephyr" } },
          },
          systemInstruction: "You are a helpful AI assistant. Keep responses concise.",
        },
        callbacks: {
          onopen: () => {
            processor.onaudioprocess = (e) => {
              const inputData = e.inputBuffer.getChannelData(0);
              const pcm16 = new Int16Array(inputData.length);
              for (let i = 0; i < inputData.length; i++) {
                pcm16[i] = Math.max(-1, Math.min(1, inputData[i])) * 0x7FFF;
              }
              const base64Data = btoa(String.fromCharCode(...new Uint8Array(pcm16.buffer)));
              
              sessionPromise.then((session) => {
                session.sendRealtimeInput({
                  media: { data: base64Data, mimeType: 'audio/pcm;rate=16000' }
                });
              });
            };
          },
          onmessage: async (message: any) => {
            const base64Audio = message.serverContent?.modelTurn?.parts?.[0]?.inlineData?.data;
            if (base64Audio && audioContextRef.current) {
              const binaryString = atob(base64Audio);
              const bytes = new Uint8Array(binaryString.length);
              for (let i = 0; i < binaryString.length; i++) {
                bytes[i] = binaryString.charCodeAt(i);
              }
              const audioBuffer = await audioContextRef.current.decodeAudioData(bytes.buffer);
              const source = audioContextRef.current.createBufferSource();
              source.buffer = audioBuffer;
              source.connect(audioContextRef.current.destination);
              source.start();
            }
          },
          onerror: (error) => {
            console.error("Live API Error:", error);
            setIsRecording(false);
          },
          onclose: () => {
            setIsRecording(false);
          }
        }
      });
      
      sessionRef.current = await sessionPromise;
    } catch (error) {
      console.error("Failed to start Live API:", error);
      setIsRecording(false);
      addMessage({
        senderId: 'ai',
        text: 'Failed to start voice session. Please check microphone permissions.',
        type: 'text',
        isAi: true
      });
    }
  };

  return (
    <div className="flex-1 flex flex-col bg-white relative h-full">
      {/* Header */}
      <header className="h-14 px-4 flex items-center justify-between bg-white sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <h2 className="font-medium text-claude-text text-sm">Assistant</h2>
        </div>

        <div className="flex items-center gap-2 bg-[#F3F2EF] p-1 rounded-lg">
          <button 
            onClick={() => setGenerationMode('text')}
            className={cn("px-3 py-1 text-xs font-medium rounded-md transition-colors", generationMode === 'text' ? "bg-white text-claude-text shadow-sm" : "text-claude-muted hover:text-claude-text")}
          >
            Chat
          </button>
          <button 
            onClick={() => setGenerationMode('image')}
            className={cn("px-3 py-1 text-xs font-medium rounded-md transition-colors", generationMode === 'image' ? "bg-white text-claude-text shadow-sm" : "text-claude-muted hover:text-claude-text")}
          >
            Image
          </button>
          <button 
            onClick={() => setGenerationMode('video')}
            className={cn("px-3 py-1 text-xs font-medium rounded-md transition-colors", generationMode === 'video' ? "bg-white text-claude-text shadow-sm" : "text-claude-muted hover:text-claude-text")}
          >
            Video
          </button>
        </div>
      </header>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        <div className="max-w-3xl mx-auto space-y-8 pb-32">
          <AnimatePresence initial={false}>
            {messages.map((msg, index) => {
              const isMe = !msg.isAi;
              
              return (
                <motion.div 
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={cn(
                    "flex gap-4",
                    isMe ? "justify-end" : "justify-start"
                  )}
                >
                  {!isMe && (
                    <div className="w-8 h-8 flex-shrink-0 mt-1">
                      <div className="w-full h-full rounded-xl bg-[#F3F2EF] flex items-center justify-center border border-claude-border">
                        <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-[#D97757]">
                          <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" fill="currentColor"/>
                        </svg>
                      </div>
                    </div>
                  )}
                  
                  <div className={cn(
                    "flex flex-col max-w-[85%]",
                    isMe ? "items-end" : "items-start"
                  )}>
                    <div className={cn(
                      "text-[15px] leading-relaxed",
                      isMe 
                        ? "bg-claude-bubble text-claude-text px-5 py-3.5 rounded-3xl rounded-tr-sm" 
                        : "text-claude-text pt-1"
                    )}>
                      {msg.type === 'text' && (
                        <div className={cn("markdown-body prose prose-sm max-w-none", isMe ? "" : "prose-slate")}>
                          <Markdown>{msg.text}</Markdown>
                        </div>
                      )}
                      {msg.type === 'image' && msg.mediaUrl && (
                        <div className="space-y-3">
                          {msg.text && <p className="text-claude-text">{msg.text}</p>}
                          <img src={msg.mediaUrl} alt="Generated" className="rounded-xl max-w-full h-auto border border-claude-border shadow-sm" />
                        </div>
                      )}
                      {msg.type === 'video' && msg.mediaUrl && (
                        <div className="space-y-3">
                          {msg.text && <p className="text-claude-text">{msg.text}</p>}
                          <video src={msg.mediaUrl} controls className="rounded-xl max-w-full h-auto border border-claude-border shadow-sm" />
                        </div>
                      )}
                      
                      {msg.groundingUrls && msg.groundingUrls.length > 0 && (
                        <div className="mt-4 pt-4 border-t border-claude-border">
                          <p className="text-xs text-claude-muted mb-2 font-medium">Sources</p>
                          <div className="flex flex-wrap gap-2">
                            {msg.groundingUrls.map((url, i) => (
                              <a key={i} href={url} target="_blank" rel="noreferrer" className="text-xs bg-[#F3F2EF] px-2.5 py-1.5 rounded-md text-claude-text hover:bg-[#EAE9E4] transition-colors truncate max-w-[250px] border border-claude-border">
                                {new URL(url).hostname}
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              );
            })}
            
            {isTyping && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex gap-4 max-w-3xl mx-auto"
              >
                <div className="w-8 h-8 flex-shrink-0 mt-1">
                  <div className="w-full h-full rounded-xl bg-[#F3F2EF] flex items-center justify-center border border-claude-border">
                    <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-5 h-5 text-[#D97757]">
                      <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" fill="currentColor"/>
                    </svg>
                  </div>
                </div>
                <div className="pt-3 flex items-center gap-1.5">
                  <div className="w-1.5 h-1.5 bg-claude-muted rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <div className="w-1.5 h-1.5 bg-claude-muted rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <div className="w-1.5 h-1.5 bg-claude-muted rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input Console */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-white via-white to-transparent pt-10 pb-6 px-4">
        <div className="max-w-3xl mx-auto flex flex-col gap-2">
          {generationMode === 'image' && (
            <div className="flex items-center gap-4 px-2">
              <div className="flex items-center gap-2">
                <span className="text-xs text-claude-muted">Model:</span>
                <select 
                  value={imageModel} 
                  onChange={(e) => setImageModel(e.target.value as any)}
                  className="text-xs bg-white border border-claude-border text-claude-text rounded-md px-2 py-1 focus:outline-none focus:border-[#D97757]"
                >
                  <option value="gemini-3-pro-image-preview">Pro Image</option>
                  <option value="gemini-3.1-flash-image-preview">Flash Image</option>
                </select>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-claude-muted">Size:</span>
                {['1K', '2K', '4K'].map(size => (
                  <button
                    key={size}
                    onClick={() => setImageSize(size as any)}
                    className={cn(
                      "text-xs px-2 py-1 rounded-md border transition-colors",
                      imageSize === size ? "bg-[#F3F2EF] border-claude-border text-claude-text font-medium" : "bg-white border-transparent text-claude-muted hover:text-claude-text"
                    )}
                  >
                    {size}
                  </button>
                ))}
              </div>
            </div>
          )}
          <form 
            onSubmit={handleSendMessage}
            className="flex flex-col bg-[#F9F8F6] border border-claude-border rounded-2xl p-2 focus-within:ring-1 focus-within:ring-[#D97757]/30 focus-within:border-[#D97757]/50 transition-all relative shadow-sm"
          >
            {selectedImage && (
              <div className="absolute -top-16 left-2 w-14 h-14 rounded-xl overflow-hidden border border-claude-border shadow-sm bg-white">
                <img src={selectedImage.url} alt="Selected" className="w-full h-full object-cover" />
                <button 
                  type="button" 
                  onClick={() => setSelectedImage(null)}
                  className="absolute top-1 right-1 bg-black/50 text-white p-0.5 rounded-full hover:bg-black/70 transition-colors"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(e);
                }
              }}
              placeholder={
                generationMode === 'text' ? "How can I help you today?" :
                generationMode === 'image' ? "Describe the image you want to generate..." :
                "Describe the video you want to generate..."
              }
              className="w-full max-h-[200px] min-h-[44px] bg-transparent border-none resize-none text-[15px] text-claude-text placeholder-claude-muted focus:ring-0 py-3 px-3 custom-scrollbar"
              rows={1}
              disabled={isTyping}
            />
            
            <div className="flex items-center justify-between pt-2 px-1">
              <div className="flex items-center gap-1">
                <input 
                  type="file" 
                  accept="image/*" 
                  ref={fileInputRef} 
                  className="hidden" 
                  onChange={handleImageUpload} 
                />
                <button 
                  type="button" 
                  onClick={() => fileInputRef.current?.click()}
                  className="p-2 text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4] rounded-lg transition-colors"
                  title="Attach image"
                >
                  <Paperclip className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-2">
                {inputText.trim() || selectedImage ? (
                  <button 
                    type="submit" 
                    disabled={isTyping}
                    className="p-2 bg-[#D97757] text-white hover:bg-[#C66646] disabled:opacity-50 disabled:hover:bg-[#D97757] rounded-lg transition-colors shadow-sm"
                  >
                    <Send className="w-4 h-4" />
                  </button>
                ) : (
                  <button 
                    type="button" 
                    onClick={toggleRecording}
                    className={cn(
                      "p-2 rounded-lg transition-colors",
                      isRecording ? "bg-rose-100 text-rose-600 hover:bg-rose-200" : "text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4]"
                    )}
                    title={isRecording ? "Stop recording" : "Start voice input"}
                  >
                    {isRecording ? <StopCircle className="w-4 h-4 animate-pulse" /> : <Mic className="w-4 h-4" />}
                  </button>
                )}
              </div>
            </div>
          </form>
          <div className="text-center mt-2">
            <span className="text-[11px] text-claude-muted">AI can make mistakes. Please verify important information.</span>
          </div>
        </div>
      </div>
    </div>
  );
}
