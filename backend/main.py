import os
import secrets
import string
from typing import Dict, Set
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from pydantic import BaseModel
import asyncio
from dotenv import load_dotenv  # Fixed this line!

load_dotenv()
load_dotenv()

app = FastAPI()

# CORS configuration - Allow all origins
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# In-memory storage
rooms: Dict[str, Dict] = {}

class RoomCreate(BaseModel):
    pass

class RoomJoin(BaseModel):
    room_code: str

def generate_room_code(length: int = 5) -> str:
    """Generate a random room code"""
    alphabet = string.ascii_uppercase + string.digits
    alphabet = alphabet.replace('O', '').replace('0', '').replace('I', '').replace('1', '')
    return ''.join(secrets.choice(alphabet) for _ in range(length))

# API Routes
@app.get("/api/health")
async def health():
    return {"message": "Encrypted Chat Server", "status": "running"}

@app.post("/api/create-room")
async def create_room():
    """Create a new chat room"""
    while True:
        room_code = generate_room_code()
        if room_code not in rooms:
            break
    
    rooms[room_code] = {
        "users": set(),
        "created_at": asyncio.get_event_loop().time()
    }
    
    return {"room_code": room_code, "message": "Room created successfully"}

@app.post("/api/validate-room")
async def validate_room(room_data: RoomJoin):
    """Check if a room exists"""
    if room_data.room_code in rooms:
        return {"valid": True, "message": "Room exists"}
    raise HTTPException(status_code=404, detail="Room not found")

@app.websocket("/ws/{room_code}")
async def websocket_endpoint(websocket: WebSocket, room_code: str):
    """WebSocket connection for chat"""
    # Accept the connection immediately
    await websocket.accept()
    
    print(f"WebSocket connection attempt for room: {room_code}")
    
    # Check if room exists
    if room_code not in rooms:
        print(f"Room {room_code} not found")
        await websocket.close(code=1000, reason="Room not found")
        return
    
    room = rooms[room_code]
    
    # Check if room is full (max 2 users)
    if len(room["users"]) >= 2:
        print(f"Room {room_code} is full")
        await websocket.close(code=1000, reason="Room is full")
        return
    
    # Add user to room
    room["users"].add(websocket)
    print(f"User joined room {room_code}. Total users: {len(room['users'])}")
    
    # Notify other user
    if len(room["users"]) == 2:
        for user in room["users"]:
            if user != websocket:
                try:
                    await user.send_json({"type": "system", "message": "Other user joined"})
                    print("Notified other user of join")
                except Exception as e:
                    print(f"Error notifying other user: {e}")
    
    try:
        while True:
            # Receive message from client
            data = await websocket.receive_json()
            print(f"Received message in room {room_code}")
            
            # Relay encrypted message to the other user in the room
            for user in room["users"]:
                if user != websocket:
                    try:
                        await user.send_json({
                            "type": "message",
                            "data": data["data"],
                            "timestamp": data.get("timestamp")
                        })
                        print(f"Relayed message to other user")
                    except Exception as e:
                        print(f"Error relaying message: {e}")
                        room["users"].discard(user)
                        
    except WebSocketDisconnect:
        print(f"User disconnected from room {room_code}")
        # Remove disconnected user
        room["users"].discard(websocket)
        
        # If room is empty, delete it
        if len(room["users"]) == 0:
            print(f"Room {room_code} is empty, deleting")
            del rooms[room_code]
        else:
            # Notify remaining user
            remaining_users = list(room["users"])
            if remaining_users:
                try:
                    await remaining_users[0].send_json({
                        "type": "system", 
                        "message": "Other user disconnected"
                    })
                    print("Notified remaining user of disconnect")
                except Exception as e:
                    print(f"Error notifying remaining user: {e}")
    except Exception as e:
        print(f"Unexpected error: {e}")
        room["users"].discard(websocket)

# Serve React frontend
frontend_build_path = "../frontend/build"
if os.path.exists(frontend_build_path) and os.path.isdir(frontend_build_path):
    # Mount static files
    app.mount("/static", StaticFiles(directory=f"{frontend_build_path}/static"), name="static")
    
    # Serve other static files
    @app.get("/{filename:path}")
    async def serve_frontend(filename: str):
        # Don't interfere with API or WebSocket routes
        if filename.startswith("api/") or filename.startswith("ws/"):
            return {"error": "Not found"}
        
        file_path = os.path.join(frontend_build_path, filename)
        
        # If file exists, serve it
        if os.path.exists(file_path) and os.path.isfile(file_path):
            return FileResponse(file_path)
        
        # Otherwise serve index.html
        return FileResponse(os.path.join(frontend_build_path, "index.html"))
else:
    print("WARNING: Frontend build folder not found! Run 'npm run build' in the frontend directory.")
    
    @app.get("/")
    async def root():
        return {
            "message": "Encrypted Chat Server", 
            "status": "running",
            "frontend": "Not built yet. Run 'npm run build' in the frontend directory"
        }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)