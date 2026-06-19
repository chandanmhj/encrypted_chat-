import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const JoinRoom = ({ setRoomCode, setIsCreator }) => {
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const validateAndJoin = async (e) => {
    e.preventDefault();
    
    if (!code.trim()) {
      setError('Please enter a room code');
      return;
    }

    const formattedCode = code.trim().toUpperCase();
    
    setLoading(true);
    setError('');

    try {
      // JUST validate - don't create
      await axios.post(`/api/validate-room`, {
        room_code: formattedCode
      });
      
      console.log('✅ Room validated, joining:', formattedCode);
      
      // Set the room code
      setRoomCode(formattedCode);
      setIsCreator(false);
      
      // Navigate to chat - DON'T create new room
      navigate(`/chat/${formattedCode}`);
    } catch (err) {
      console.error('Join error:', err);
      if (err.response?.status === 404) {
        setError('Room not found. Please check the code.');
      } else {
        setError('Failed to join room. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gray-800 rounded-xl p-8 shadow-2xl border border-gray-700">
      <h2 className="text-2xl font-semibold mb-6 text-white">Join Existing Room</h2>
      <form onSubmit={validateAndJoin}>
        <input
          type="text"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="Enter room code (e.g., K7F4P)"
          className="w-full p-4 bg-gray-800 border border-gray-700 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 mb-4"
          maxLength="5"
          autoComplete="off"
        />
        <button
          type="submit"
          disabled={loading}
          className="w-full bg-gray-700 hover:bg-gray-600 text-white font-semibold py-3 px-6 rounded-lg transition duration-200 ease-in-out disabled:opacity-50"
        >
          {loading ? 'Joining...' : 'Join Room'}
        </button>
        {error && (
          <div className="mt-4 p-3 bg-red-900/50 border border-red-700 rounded-lg">
            <p className="text-red-400 text-sm">{error}</p>
          </div>
        )}
        <p className="text-xs text-gray-500 mt-4 text-center">
          Enter the 5-character code shared by your friend
        </p>
      </form>
    </div>
  );
};

export default JoinRoom;