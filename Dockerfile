FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY . .

EXPOSE 8000

CMD ["uvicorn", "server.asgi:application", "--host", "0.0.0.0", "--port", "8000", "--ws", "websockets", "--ws-max-size", "4096", "--ws-max-queue", "8"]
