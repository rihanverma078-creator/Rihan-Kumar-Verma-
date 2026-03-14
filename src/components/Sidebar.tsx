import { useState, useEffect, useCallback } from 'react';
import { User } from 'firebase/auth';
import { collection, query, where, onSnapshot, orderBy, doc, setDoc, getDoc, getDocs, addDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase';
import { Search, Edit, MoreVertical, LogOut, Pin, MessageSquare } from 'lucide-react';
import { cn } from '../lib/utils';
import { formatDistanceToNow } from 'date-fns';

interface SidebarProps {
  user: User;
  onLogout: () => void;
  activeChatId: string | null;
  setActiveChatId: (id: string) => void;
}

export function Sidebar({ user, onLogout, activeChatId, setActiveChatId }: SidebarProps) {
  const [chats, setChats] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    // Ensure user profile exists
    const ensureUserProfile = async () => {
      const userRef = doc(db, 'users', user.uid);
      const userSnap = await getDoc(userRef);
      if (!userSnap.exists()) {
        await setDoc(userRef, {
          uid: user.uid,
          displayName: user.displayName || 'User',
          email: user.email,
          photoURL: user.photoURL,
          status: 'online',
          lastSeen: serverTimestamp()
        });
      }
    };
    ensureUserProfile();

    const q = query(
      collection(db, 'chats'),
      where('participants', 'array-contains', user.uid),
      orderBy('updatedAt', 'desc')
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const chatData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setChats(chatData);
    });

    return () => unsubscribe();
  }, [user]);

  const pinnedChats = chats.filter(c => c.pinnedBy?.includes(user.uid));
  const recentChats = chats.filter(c => !c.pinnedBy?.includes(user.uid));

  const filteredChats = [...pinnedChats, ...recentChats].filter(chat => 
    chat.name?.toLowerCase().includes(searchQuery.toLowerCase()) || 
    chat.lastMessage?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const createNewChat = useCallback(async () => {
    const email = prompt("Enter the email of the user you want to chat with:");
    if (!email || email === user.email) return;

    try {
      // Find user by email
      const usersRef = collection(db, 'users');
      const q = query(usersRef, where('email', '==', email));
      const snapshot = await getDocs(q);
      
      if (snapshot.empty) {
        alert("User not found!");
        return;
      }

      const otherUser = snapshot.docs[0].data();
      
      // Check if chat already exists
      const existingChat = chats.find(c => 
        !c.isGroup && c.participants.includes(otherUser.uid)
      );

      if (existingChat) {
        setActiveChatId(existingChat.id);
        return;
      }

      // Create new chat
      const chatData = {
        participants: [user.uid, otherUser.uid],
        isGroup: false,
        updatedAt: serverTimestamp(),
        name: otherUser.displayName,
        pinnedBy: []
      };

      const docRef = await addDoc(collection(db, 'chats'), chatData);
      setActiveChatId(docRef.id);
    } catch (error) {
      console.error("Error creating chat:", error);
      alert("Failed to create chat.");
    }
  }, [chats, user, setActiveChatId]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        createNewChat();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [createNewChat]);

  return (
    <aside className="w-[260px] bg-claude-sidebar border-r border-claude-border flex flex-col h-full flex-shrink-0">
      {/* Header */}
      <div className="p-4 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 bg-white rounded-lg flex items-center justify-center border border-claude-border shadow-sm">
            <svg viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" className="w-4 h-4 text-[#D97757]">
              <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" fill="currentColor"/>
            </svg>
          </div>
          <h2 className="font-serif font-medium text-claude-text text-lg">Assistant</h2>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={createNewChat} className="p-1.5 text-claude-muted hover:text-claude-text hover:bg-[#EAE9E4] rounded-md transition-colors" title="New Chat (Cmd/Ctrl + N)">
            <Edit className="w-4 h-4" />
          </button>
          <button onClick={() => setActiveChatId('ai-assistant')} className="p-1.5 text-claude-muted hover:text-[#D97757] hover:bg-[#EAE9E4] rounded-md transition-colors" title="AI Assistant">
            <MessageSquare className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Search */}
      <div className="px-4 pb-4">
        <div className="relative">
          <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-claude-muted" />
          <input 
            type="text" 
            placeholder="Search chats..." 
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-white border border-claude-border rounded-lg py-1.5 pl-8 pr-3 text-sm text-claude-text placeholder-claude-muted focus:outline-none focus:ring-1 focus:ring-[#D97757] focus:border-[#D97757] transition-all shadow-sm"
          />
        </div>
      </div>

      {/* Chat List */}
      <div className="flex-1 overflow-y-auto custom-scrollbar">
        {filteredChats.length === 0 ? (
          <div className="p-8 text-center text-claude-muted flex flex-col items-center">
            <p className="text-sm">No conversations</p>
          </div>
        ) : (
          <div className="px-3 pb-4 space-y-0.5">
            <div className="text-xs font-medium text-claude-muted px-2 py-2">Recent</div>
            {filteredChats.map(chat => {
              const isPinned = chat.pinnedBy?.includes(user.uid);
              return (
                <button
                  key={chat.id}
                  onClick={() => setActiveChatId(chat.id)}
                  className={cn(
                    "w-full flex items-center gap-3 px-2 py-2 rounded-lg text-left transition-all group",
                    activeChatId === chat.id 
                      ? "bg-white shadow-sm border border-claude-border" 
                      : "hover:bg-[#EAE9E4] border border-transparent"
                  )}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between">
                      <h3 className="font-medium text-claude-text text-sm truncate pr-2">
                        {chat.name || 'Unknown Chat'}
                      </h3>
                      {isPinned && <Pin className="w-3 h-3 text-claude-muted flex-shrink-0" />}
                    </div>
                    <p className="text-xs text-claude-muted truncate mt-0.5">
                      {chat.lastMessage || 'No messages yet'}
                    </p>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* User Profile Footer */}
      <div className="p-3 border-t border-claude-border mt-auto">
        <div className="flex items-center justify-between hover:bg-[#EAE9E4] p-2 rounded-lg transition-colors cursor-pointer" onClick={onLogout} title="Click to logout">
          <div className="flex items-center gap-2 min-w-0">
            <img 
              src={user.photoURL || `https://ui-avatars.com/api/?name=${user.displayName}&background=F3F2EF&color=1A1A1A`} 
              alt="Profile" 
              className="w-8 h-8 rounded-full object-cover border border-claude-border"
              referrerPolicy="no-referrer"
            />
            <div className="truncate">
              <h2 className="font-medium text-claude-text text-sm truncate">{user.displayName}</h2>
            </div>
          </div>
          <LogOut className="w-4 h-4 text-claude-muted" />
        </div>
      </div>
    </aside>
  );
}
