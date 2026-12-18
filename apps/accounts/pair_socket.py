import json
import time

from asgiref.sync import async_to_sync
from channels.layers import get_channel_layer
from .conversations import ChatSocket, still_member


def changed(pk):
    async_to_sync(get_channel_layer().group_send)(f"pair.{pk}", {"type": "chat.changed"})


class PairSocket(ChatSocket):
    async def authorize(self, token):
        if self.scope["url_route"]["kwargs"]["pk"] > 2**63-1:
            return None
        result = await super().authorize(token)
        if result:
            return result[0], f"pair.{self.room_id}"

    async def receive(self, text_data=None, bytes_data=None):
        if not self.group:
            return await super().receive(text_data, bytes_data)
        if self.expired or not text_data or len(text_data)>150 or time.monotonic()<getattr(self,"after",0):
            return
        self.after = time.monotonic()+0.25
        try:
            data = json.loads(text_data)
        except ValueError:
            return
        if not isinstance(data,dict) or data.get("section") not in ("code","javascript","notes","mentor"):
            return
        line = data.get("line",0)
        if type(line) is not int or not 0<=line<=24001:
            return
        if not await still_member("direct",self.room_id,self.viewer_id):
            return await self.close(code=4403)
        await self.channel_layer.group_send(self.group,dict(type="pair.cursor",sender=self.viewer_id,
                                                          line=line,section=data["section"]))

    async def pair_cursor(self,event):
        if self.group and not self.expired and self.viewer_id!=event["sender"]:
            if await still_member("direct",self.room_id,self.viewer_id):
                await self.send(text_data=json.dumps(dict(type="cursor",section=event["section"],line=event["line"])))
            else:
                await self.close(code=4403)
