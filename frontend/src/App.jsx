import React, { useState } from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import CreateRoom from './components/CreateRoom';
import JoinRoom from './components/JoinRoom';
import ChatRoom from './components/ChatRoom';

function App() {
  const [roomCode, setRoomCode] = useState('');
  const [isCreator, setIsCreator] = useState(false);

  return (
    <Router>
      <div className="min-h-screen bg-gradient-to-br from-gray-900 to-gray-800">
        <div className="container mx-auto px-4 py-8">
          <header className="text-center mb-12">
            <h1 className="text-4xl md:text-5xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-blue-400 to-purple-500 mb-4">
              Encrypted Chat
            </h1>
            <p className="text-gray-400 text-lg">
              Private, temporary, and end-to-end encrypted conversations
            </p>
          </header>

          <Routes>
            <Route path="/" element={
              <div className="max-w-md mx-auto space-y-6">
                <CreateRoom setRoomCode={setRoomCode} setIsCreator={setIsCreator} />
                <JoinRoom setRoomCode={setRoomCode} setIsCreator={setIsCreator} />
              </div>
            } />
            <Route path="/chat/:roomCode" element={
              <ChatRoom roomCode={roomCode} isCreator={isCreator} />
            } />
          </Routes>
        </div>
      </div>
    </Router>
  );
}

export default App;