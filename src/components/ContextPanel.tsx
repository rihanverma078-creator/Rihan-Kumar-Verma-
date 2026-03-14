import { useState, useEffect } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../firebase';
import { X, Bell, Image as ImageIcon, FileText, Link as LinkIcon, ChevronRight } from 'lucide-react';
import { motion } from 'motion/react';

interface ContextPanelProps {
  chatId: string;
  onClose: () => void;
}

export function ContextPanel({ chatId, onClose }: ContextPanelProps) {
  const [chatDetails, setChatDetails] = useState<any>(null);

  useEffect(() => {
    const fetchChatDetails = async () => {
      const chatRef = doc(db, 'chats', chatId);
      const chatSnap = await getDoc(chatRef);
      if (chatSnap.exists()) {
        setChatDetails(chatSnap.data());
      }
    };
    fetchChatDetails();
  }, [chatId]);

  return (
    <motion.aside 
      initial={{ width: 0, opacity: 0 }}
      animate={{ width: 320, opacity: 1 }}
      exit={{ width: 0, opacity: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
      className="bg-[#F9F8F6] border-l border-claude-border flex flex-col h-full overflow-hidden flex-shrink-0"
    >
      {/* Header */}
      <div className="h-14 px-4 border-b border-claude-border flex items-center justify-between flex-shrink-0 bg-white">
        <h3 className="font-medium text-claude-text text-sm">Contact Info</h3>
        <button onClick={onClose} className="p-1.5 text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4] rounded-md transition-colors">
          <X className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {/* Profile Section */}
        <div className="p-6 flex flex-col items-center border-b border-claude-border bg-white">
          <div className="w-20 h-20 rounded-full bg-[#F3F2EF] mb-4 overflow-hidden border border-claude-border">
            <img 
              src={`https://ui-avatars.com/api/?name=${chatDetails?.name || 'User'}&background=F3F2EF&color=1A1A1A&size=128`} 
              alt="Avatar" 
              className="w-full h-full object-cover"
            />
          </div>
          <h2 className="text-lg font-medium text-claude-text mb-1">{chatDetails?.name || 'Loading...'}</h2>
          <p className="text-[13px] text-claude-muted mb-4">Senior Product Designer</p>
          
          <div className="flex gap-4 w-full justify-center">
            <button className="flex flex-col items-center gap-1.5 text-claude-muted hover:text-claude-text transition-colors">
              <div className="w-9 h-9 rounded-full bg-[#F3F2EF] flex items-center justify-center border border-claude-border hover:bg-[#EAE9E4] transition-colors">
                <Bell className="w-4 h-4" />
              </div>
              <span className="text-[11px] font-medium">Mute</span>
            </button>
          </div>
        </div>

        {/* Shared Media */}
        <div className="p-5 border-b border-claude-border bg-white mt-2">
          <div className="flex items-center justify-between mb-4">
            <h4 className="text-[13px] font-medium text-claude-text">Shared Media</h4>
            <button className="text-[11px] font-medium text-claude-muted hover:text-claude-text transition-colors">See all</button>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {[1, 2, 3, 4, 5, 6].map(i => (
              <div key={i} className="aspect-square bg-[#F3F2EF] rounded-lg overflow-hidden border border-claude-border">
                <img 
                  src={`https://picsum.photos/seed/${chatId}-${i}/200/200`} 
                  alt="Shared media" 
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Files & Links */}
        <div className="p-3 bg-white mt-2 flex-1">
          <div className="space-y-0.5">
            <button className="w-full flex items-center justify-between p-2.5 hover:bg-[#F3F2EF] rounded-lg transition-colors group">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-md bg-[#F3F2EF] text-claude-muted group-hover:text-claude-text flex items-center justify-center border border-claude-border transition-colors">
                  <FileText className="w-4 h-4" />
                </div>
                <span className="text-[13px] text-claude-text font-medium">Documents</span>
              </div>
              <ChevronRight className="w-4 h-4 text-claude-muted group-hover:text-claude-text transition-colors" />
            </button>
            <button className="w-full flex items-center justify-between p-2.5 hover:bg-[#F3F2EF] rounded-lg transition-colors group">
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-md bg-[#F3F2EF] text-claude-muted group-hover:text-claude-text flex items-center justify-center border border-claude-border transition-colors">
                  <LinkIcon className="w-4 h-4" />
                </div>
                <span className="text-[13px] text-claude-text font-medium">Links</span>
              </div>
              <ChevronRight className="w-4 h-4 text-claude-muted group-hover:text-claude-text transition-colors" />
            </button>
          </div>
        </div>
      </div>
    </motion.aside>
  );
}
