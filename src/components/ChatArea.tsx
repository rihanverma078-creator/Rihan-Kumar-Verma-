import { useState, useEffect, useRef } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, orderBy, doc, getDoc, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Phone, Video, Info, MoreVertical, Paperclip, Mic, Smile, Send, Image as ImageIcon } from 'lucide-react';
import { cn } from '../lib/utils';
import { format } from 'date-fns';
import { motion, AnimatePresence } from 'motion/react';

interface ChatAreaProps {
  chatId: string;
  user: User;
  onToggleContext: () => void;
}

export function ChatArea({ chatId, user, onToggleContext }: ChatAreaProps) {
  const [messages, setMessages] = useState<any[]>([]);
  const [chatDetails, setChatDetails] = useState<any>(null);
  const [inputText, setInputText] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fetchChatDetails = async () => {
      const chatRef = doc(db, 'chats', chatId);
      const chatSnap = await getDoc(chatRef);
      if (chatSnap.exists()) {
        setChatDetails(chatSnap.data());
      }
    };
    fetchChatDetails();

    const q = query(
      collection(db, `chats/${chatId}/messages`),
      orderBy('createdAt', 'asc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setMessages(msgs);
      setTimeout(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
      }, 100);
    });

    return () => unsubscribe();
  }, [chatId]);

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;

    const messageData = {
      chatId,
      senderId: user.uid,
      text: inputText,
      createdAt: serverTimestamp(),
      type: 'text',
      isReadBy: [user.uid]
    };

    setInputText('');
    await addDoc(collection(db, `chats/${chatId}/messages`), messageData);
  };

  return (
    <div className="flex-1 flex flex-col bg-white relative h-full">
      {/* Header */}
      <header className="h-14 px-4 border-b border-claude-border flex items-center justify-between bg-white sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="relative">
            <div className="w-8 h-8 rounded-full bg-[#F3F2EF] flex items-center justify-center overflow-hidden border border-claude-border">
              {chatDetails?.isGroup ? (
                <span className="text-claude-text font-medium text-sm">{chatDetails?.name?.charAt(0) || 'G'}</span>
              ) : (
                <img 
                  src={`https://ui-avatars.com/api/?name=${chatDetails?.name || 'User'}&background=F3F2EF&color=1A1A1A`} 
                  alt="Avatar" 
                  className="w-full h-full object-cover"
                />
              )}
            </div>
            <div className="absolute bottom-0 right-0 w-2.5 h-2.5 bg-emerald-500 border-2 border-white rounded-full"></div>
          </div>
          <div>
            <h2 className="font-medium text-claude-text text-sm">{chatDetails?.name || 'Loading...'}</h2>
            <p className="text-[11px] text-claude-muted">Online</p>
          </div>
        </div>

        <div className="flex items-center gap-1">
          <button className="p-1.5 text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4] rounded-md transition-colors">
            <Phone className="w-4 h-4" />
          </button>
          <button className="p-1.5 text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4] rounded-md transition-colors">
            <Video className="w-4 h-4" />
          </button>
          <div className="w-px h-4 bg-claude-border mx-1"></div>
          <button onClick={onToggleContext} className="p-1.5 text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4] rounded-md transition-colors">
            <Info className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Messages Feed */}
      <div className="flex-1 overflow-y-auto p-4 custom-scrollbar">
        <div className="max-w-3xl mx-auto space-y-6 pb-24">
          <AnimatePresence initial={false}>
            {messages.map((msg, index) => {
              const isMe = msg.senderId === user.uid;
              const showAvatar = !isMe && (index === 0 || messages[index - 1].senderId !== msg.senderId);
              
              return (
                <motion.div 
                  key={msg.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.2 }}
                  className={cn(
                    "flex gap-3",
                    isMe ? "justify-end" : "justify-start"
                  )}
                >
                  {!isMe && (
                    <div className="w-8 h-8 flex-shrink-0 mt-1">
                      {showAvatar && (
                        <img 
                          src={`https://ui-avatars.com/api/?name=${msg.senderId}&background=F3F2EF&color=1A1A1A`} 
                          alt="Avatar" 
                          className="w-full h-full rounded-full object-cover border border-claude-border"
                        />
                      )}
                    </div>
                  )}
                  
                  <div className={cn(
                    "flex flex-col max-w-[75%]",
                    isMe ? "items-end" : "items-start"
                  )}>
                    <div className={cn(
                      "px-4 py-2.5 rounded-2xl shadow-sm text-[15px] leading-relaxed",
                      isMe 
                        ? "bg-claude-text text-white rounded-tr-sm" 
                        : "bg-claude-bubble text-claude-text rounded-tl-sm border border-claude-border"
                    )}>
                      {msg.text}
                    </div>
                    <span className="text-[10px] text-claude-muted mt-1 px-1">
                      {msg.createdAt ? format(msg.createdAt.toDate(), 'h:mm a') : 'Sending...'}
                    </span>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
          <div ref={messagesEndRef} />
        </div>
      </div>

      {/* Input Console */}
      <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-white via-white to-transparent pt-10 pb-6 px-4">
        <div className="max-w-3xl mx-auto">
          <form 
            onSubmit={handleSendMessage}
            className="flex flex-col bg-[#F9F8F6] border border-claude-border rounded-2xl p-2 focus-within:ring-1 focus-within:ring-[#D97757]/30 focus-within:border-[#D97757]/50 transition-all shadow-sm"
          >
            <textarea
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSendMessage(e);
                }
              }}
              placeholder="Message..."
              className="w-full max-h-[200px] min-h-[44px] bg-transparent border-none resize-none text-[15px] text-claude-text placeholder-claude-muted focus:ring-0 py-3 px-3 custom-scrollbar"
              rows={1}
            />
            
            <div className="flex items-center justify-between pt-2 px-1">
              <div className="flex items-center gap-1">
                <button type="button" className="p-2 text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4] rounded-lg transition-colors">
                  <Paperclip className="w-4 h-4" />
                </button>
                <button type="button" className="p-2 text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4] rounded-lg transition-colors">
                  <ImageIcon className="w-4 h-4" />
                </button>
              </div>
              
              <div className="flex items-center gap-1">
                <button type="button" className="p-2 text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4] rounded-lg transition-colors">
                  <Mic className="w-4 h-4" />
                </button>
                <button 
                  type="submit" 
                  disabled={!inputText.trim()}
                  className="p-2 bg-[#D97757] text-white hover:bg-[#C66646] disabled:opacity-50 disabled:hover:bg-[#D97757] rounded-lg transition-colors shadow-sm ml-1"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
