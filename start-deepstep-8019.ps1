$ErrorActionPreference = 'Stop'
$env:VITE_BACKEND_TARGET = 'http://127.0.0.1:8019'
Start-Process -WorkingDirectory $PSScriptRoot -FilePath "$PSScriptRoot\.venv\Scripts\python.exe" -ArgumentList '-m uvicorn server.asgi:application --host 127.0.0.1 --port 8019' -WindowStyle Hidden
Start-Process -WorkingDirectory "$PSScriptRoot\frontend" -FilePath node.exe -ArgumentList 'node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173 --strictPort' -WindowStyle Hidden
