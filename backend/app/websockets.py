from fastapi import WebSocket
from typing import List

class ConnectionManager:
    def __init__(self):
        self.active_connections: List[WebSocket] = []

    async def connect(self, websocket: WebSocket):
        """新しいWebSocket接続を受け入れる"""
        await websocket.accept()
        self.active_connections.append(websocket)

    def disconnect(self, websocket: WebSocket):
        """WebSocket接続を切断する"""
        self.active_connections.remove(websocket)

    async def broadcast(self, data: str):
        """接続中の全てのクライアントにデータをブロードキャストする"""
        for connection in self.active_connections:
            await connection.send_text(data)

# アプリケーション全体で共有するためのインスタンスを作成
manager = ConnectionManager()