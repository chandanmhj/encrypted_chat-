import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { format } from 'date-fns';

const ChatRoom = ({ roomCode, isCreator }) => {
  const [messages, setMessages] = useState([]);
  const [inputMessage, setInputMessage] = useState('');
  const [connected, setConnected] = useState(false);
  const [friendOnline, setFriendOnline] = useState(false);
  const [cryptoKey, setCryptoKey] = useState(null);
  const [error, setError] = useState('');
  const wsRef = useRef(null);
  const messagesEndRef = useRef(null);
  const navigate = useNavigate();

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const deriveKey = useCallback(async () => {
    try {
      console.log('🔑 Deriving key for:', roomCode);
      const encoder = new TextEncoder();
      
      const keyMaterial = await window.crypto.subtle.importKey(
        'raw',
        encoder.encode(roomCode),
        { name: 'PBKDF2' },
        false,
        ['deriveKey']
      );
      
      const key = await window.crypto.subtle.deriveKey(
        {
          name: 'PBKDF2',
          salt: encoder.encode('fixed-salt'),
          iterations: 100000,
          hash: 'SHA-256'
        },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt', 'decrypt']
      );
      
      console.log('✅ Key ready');
      setCryptoKey(key);
      return key;
    } catch (err) {
      console.error('Key error:', err);
      setError('Encryption failed');
      return null;
    }
  }, [roomCode]);

  const encryptMessage = async (message, key) => {
    try {
      const encoder = new TextEncoder();
      const iv = window.crypto.getRandomValues(new Uint8Array(12));
      const encrypted = await window.crypto.subtle.encrypt(
        { name: 'AES-GCM', iv },
        key,
        encoder.encode(message)
      );
      
      const combined = new Uint8Array(iv.length + encrypted.byteLength);
      combined.set(iv);
      combined.set(new Uint8Array(encrypted), iv.length);
      
      return btoa(String.fromCharCode(...combined));
    } catch (err) {
      console.error('Encrypt error:', err);
      throw err;
    }
  };

  const decryptMessage = async (encryptedData, key) => {
    try {
      const data = Uint8Array.from(atob(encryptedData), c => c.charCodeAt(0));
      const iv = data.slice(0, 12);
      const encrypted = data.slice(12);
      
      const decrypted = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv },
        key,
        encrypted
      );
      
      return new TextDecoder().decode(decrypted);
    } catch (err) {
      console.error('Decrypt error:', err);
      return '[Encrypted]';
    }
  };

  useEffect(() => {
    if (!roomCode) {
      console.error('No room code');
      return;
    }

    let mounted = true;
    let ws = null;

    const connect = async () => {
      const key = await deriveKey();
      if (!key) return;

      try {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${protocol}//${window.location.host}/ws/${roomCode}`;
        
        console.log('🔌 Connecting to:', url);
        ws = new WebSocket(url);
        wsRef.current = ws;

        ws.onopen = () => {
          console.log('✅ Connected to room:', roomCode);
          if (mounted) {
            setConnected(true);
            setError('');
            
            // Immediately check if other user is present by sending a ping
            setTimeout(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({ type: 'ping' }));
              }
            }, 1000);
          }
        };

        ws.onmessage = async (event) => {
          try {
            const data = JSON.parse(event.data);
            console.log('📨 Received:', data.type, data);
            
            if (data.type === 'system') {
              if (data.message === 'Other user joined') {
                console.log('👤 FRIEND JOINED!');
                setFriendOnline(true);
              } else if (data.message === 'Other user disconnected') {
                console.log('👤 Friend left');
                setFriendOnline(false);
              }
            } else if (data.type === 'message') {
              const text = await decryptMessage(data.data, key);
              setMessages(prev => [...prev, {
                text,
                timestamp: data.timestamp,
                isOwn: false
              }]);
            } else if (data.type === 'pong') {
              // Server responded to ping - means other user might be there
              console.log('🏓 Received pong');
            }
          } catch (err) {
            console.error('Message error:', err);
          }
        };

        ws.onclose = (event) => {
          console.log('🔌 Disconnected from room:', roomCode, 'Code:', event.code);
          if (mounted) {
            setConnected(false);
            setFriendOnline(false);
          }
        };

        ws.onerror = (err) => {
          console.error('WebSocket error:', err);
        };
      } catch (err) {
        console.error('Connection error:', err);
      }
    };

    connect();

    return () => {
      console.log('Cleaning up connection for room:', roomCode);
      mounted = false;
      if (ws) {
        ws.close(1000, 'Component unmounting');
      }
    };
  }, [roomCode, deriveKey]);

  const sendMessage = async (e) => {
    e.preventDefault();
    
    if (!inputMessage.trim()) {
      return;
    }
    
    if (!connected) {
      setError('Not connected');
      return;
    }
    
    if (!cryptoKey || !wsRef.current) {
      setError('Not ready');
      return;
    }

    try {
      console.log('📤 Sending message...');
      const encrypted = await encryptMessage(inputMessage, cryptoKey);
      
      wsRef.current.send(JSON.stringify({
        data: encrypted,
        timestamp: new Date().toISOString()
      }));
      
      setMessages(prev => [...prev, {
        text: inputMessage,
        timestamp: new Date().toISOString(),
        isOwn: true
      }]);
      
      setInputMessage('');
      setError('');
    } catch (err) {
      console.error('Send error:', err);
      setError('Failed to send');
    }
  };

  // Allow typing if connected AND (friend is online OR we're the creator waiting)
  const canType = connected && (friendOnline || (isCreator && messages.length === 0));

  return (
    <div className="max-w-4xl mx-auto bg-gray-800 rounded-xl shadow-2xl border border-gray-700 overflow-hidden">
      {/* Header */}
      <div className="bg-gray-900 p-4 border-b border-gray-700">
        <div className="flex justify-between items-center">
          <h2 className="text-xl font-semibold text-white">Room: {roomCode}</h2>
          <button
            onClick={() => navigate('/')}
            className="px-3 py-1 bg-red-600 hover:bg-red-700 text-white text-sm rounded-lg"
          >
            Leave
          </button>
        </div>
        {isCreator && (
          <p className="text-sm text-gray-500 mt-2">
            Share code: <span className="font-mono text-blue-400 bg-gray-700 px-2 py-1 rounded">{roomCode}</span>
          </p>
        )}
      </div>

      {/* Status */}
      <div className="bg-gray-800 px-4 py-2 border-b border-gray-700">
        <div className="flex items-center justify-between text-sm">
          <div className="flex items-center space-x-4">
            <span className="text-gray-400">Status:</span>
            <span className={connected ? "text-green-400" : "text-yellow-500"}>
              {connected ? "● Connected" : "○ Connecting"}
            </span>
            {friendOnline && (
              <span className="text-green-400 font-bold text-base animate-pulse">
                ● FRIEND ONLINE
              </span>
            )}
          </div>
          <span className="text-gray-500">
            {friendOnline ? '2/2 users' : '1/2 users'}
          </span>
        </div>
        {error && (
          <div className="mt-2 p-2 bg-red-900/50 text-red-400 text-xs rounded">
            {error}
          </div>
        )}
      </div>

      {/* Messages */}
      <div className="h-96 overflow-y-auto p-4 space-y-4 bg-gray-800">
        {messages.length === 0 ? (
          <div className="text-center text-gray-500 mt-20">
            <p className="text-lg">💬 No messages</p>
            <p className="text-sm mt-2">
              {!connected ? "Connecting..." : 
               !friendOnline ? "⏳ Waiting for friend to join..." : 
               "✨ Friend is online! Say hello!"}
            </p>
          </div>
        ) : (
          messages.map((msg, i) => (
            <div key={i} className={`flex ${msg.isOwn ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[70%] rounded-lg p-3 ${
                msg.isOwn ? 'bg-blue-600 text-white' : 'bg-gray-700 text-gray-200'
              }`}>
                <p className="break-words">{msg.text}</p>
                <p className="text-xs mt-1 opacity-75">
                  {format(new Date(msg.timestamp), 'HH:mm')}
                </p>
              </div>
            </div>
          ))
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Input - Always enabled for testing */}
      <form onSubmit={sendMessage} className="p-4 bg-gray-900 border-t border-gray-700">
        <div className="flex space-x-4">
          <input
            type="text"
            value={inputMessage}
            onChange={(e) => setInputMessage(e.target.value)}
            placeholder={
              !connected ? "Connecting..." :
              "Type your message..."
            }
            disabled={!connected}
            className="flex-1 p-4 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!connected || !inputMessage.trim()}
            className="bg-blue-600 hover:bg-blue-700 text-white font-semibold py-4 px-8 rounded-lg disabled:opacity-50"
          >
            Send
          </button>
        </div>
        
        {/* Debug info */}
        <div className="text-xs text-gray-600 mt-2 text-center">
          Connected: {connected ? '✅' : '❌'} | 
          Friend: {friendOnline ? '✅' : '❌'} | 
          Room: {roomCode}
        </div>
      </form>
    </div>
  );
};

export default ChatRoom;