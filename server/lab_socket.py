"""Private echo exercise. No rooms, persistence or code execution."""
from time import monotonic

from channels.generic.websocket import AsyncWebsocketConsumer


class LabSocket(AsyncWebsocketConsumer):
    async def connect(self):
        self.started = monotonic()
        self.count = 0
        await self.accept()

    async def receive(self, text_data=None, bytes_data=None):
        now = monotonic()
        if now - self.started >= 1:
            self.started, self.count = now, 0
        self.count += 1
        if self.count > 10:
            await self.close(code=1008)
        elif text_data is None:
            await self.close(code=1003)
        elif len(text_data) > 1000:
            await self.close(code=1009)
        else:
            await self.send(text_data=text_data)
