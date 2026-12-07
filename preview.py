from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import URLError
from urllib.request import Request, urlopen
import hashlib
import webbrowser


ROOT = Path(__file__).resolve().parent
PORT = 8731
URL = f"http://127.0.0.1:{PORT}/Homepage/index.html"
BACKEND_URL = "http://127.0.0.1:8732/"
PROJECT_ID = hashlib.sha256(str(ROOT).encode()).hexdigest()[:16]


class PreviewHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("X-FocusFlow-Preview", PROJECT_ID)
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


def backend_is_available():
    try:
        with urlopen(BACKEND_URL + "runtime-config.js", timeout=1) as response:
            return response.read(256).strip() == b"window.focusFlowBackend = true;"
    except (URLError, OSError):
        return False


def main():
    if backend_is_available():
        print(f"已開啟使用資料庫的 FocusFlow：{BACKEND_URL}", flush=True)
        webbrowser.open(BACKEND_URL)
        return
    # 固定預覽網址，重新啟動後瀏覽器仍能找到同一份學習紀錄。
    try:
        server = ThreadingHTTPServer(
            ("127.0.0.1", PORT), partial(PreviewHandler, directory=str(ROOT))
        )
    except OSError:
        try:
            with urlopen(Request(URL, method="HEAD"), timeout=2) as response:
                if response.headers.get("X-FocusFlow-Preview") == PROJECT_ID:
                    webbrowser.open(URL)
                    return
        except (URLError, OSError):
            pass
        raise SystemExit(f"預覽網址無法啟動，請確認連接埠 {PORT} 是否已被其他程式使用。")

    with server:
        print(f"本機預覽已開啟：{URL}", flush=True)
        webbrowser.open(URL)
        server.serve_forever()


if __name__ == "__main__":
    main()
