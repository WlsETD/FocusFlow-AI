@echo off
setlocal
cd /d "%~dp0"
python -c "from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler; import webbrowser; server = ThreadingHTTPServer(('127.0.0.1', 0), SimpleHTTPRequestHandler); webbrowser.open('http://127.0.0.1:' + str(server.server_port) + '/learn.html'); server.serve_forever()"
if errorlevel 1 pause
