import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';

const CreateRoom = ({ setRoomCode, setIsCreator }) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const createRoom = async () => {
    setLoading(true);
    setError('');
    
    try {
      const response = await axios.post(`/api/create-room`);
      const { room_code } = response.data;
      
      console.log('Room created with code:', room_code);
      
      // CRITICAL: Set the room code before navigating
      setRoomCode(room_code);
      setIsCreator(true);
      
      // Navigate to chat room
      navigate(`/chat/${room_code}`);
    } catch (err) {
      console.error('Create room error:', err);
      setError('Failed to create room. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gray-800 rounded-xl p-8 shadow-2xl border border-gray-700">
      <h2 className="text-2xl font-semibold mb-6 text-white">Create New Room</h2>
      <button
        onClick={createRoom}
        disabled={loading}
        className="w-full bg-blue-600 hover:bg-blue-700 text-white font-semibold py-3 px-6 rounded-lg transition duration-200 ease-in-out disabled:opacity-50"
      >
        {loading ? 'Creating...' : 'Generate Room Code'}
      </button>
      {error && <p className="text-red-400 mt-4 text-sm">{error}</p>}
    </div>
  );
};

export default CreateRoom;