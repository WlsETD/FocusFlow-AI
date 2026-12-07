// This copy is loaded by static previews. The server provides its own runtime config.
window.focusFlowBackend = false;

(() => {
  const origin = 'http://127.0.0.1:8732';
  const path = location.pathname;
  const teacher = /\/Teacher(?:\/index\.html)?\/?$/i.test(path);
  const login = /\/login-page(?:\/index\.html)?\/?$/i.test(path);
  if (/\/Homepage(?:\/index\.html)?\/?$/i.test(path)) return;
  const destination = teacher ? '/Teacher/index.html' : login ? '/login-page/index.html'
    : /\/learn\.html$/i.test(path) ? '/learn.html' : /\/index\.html$/i.test(path) ? '/index.html' : '';
  if (!destination) return;

  document.documentElement.style.visibility = "hidden";
  if (location.origin !== origin) {
    location.replace(origin + destination + location.search + location.hash);
    return;
  }
  document.addEventListener("DOMContentLoaded", () => {
    const message = document.createElement("main");
    message.style.padding = "2rem";
    const title = document.createElement("h1");
    title.textContent = "目前無法連線到 FocusFlow 資料庫服務";
    const retry = document.createElement("a");
    retry.href = origin + "/login-page/index.html";
    retry.textContent = "重新開啟資料庫登入頁";
    message.append(title, retry);
    document.body.replaceChildren(message);
    document.documentElement.style.visibility = "";
  }, { once: true });
})();
