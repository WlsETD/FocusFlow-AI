# FocusFlow LINE 登入

使用 LINE Login v2.1。第一次授權 LINE 後，使用者需用原有的 FocusFlow 帳密完成綁定。下次用同一個 LINE 帳號登入時會直接進入原有的學生端或教師端。課程、收藏、修課與學習進度仍屬於原本的 FocusFlow 帳號。教師權限沿用資料庫原有角色。

## 啟用真實 LINE 登入

1. 在 LINE Developers Console 建立 **LINE Login** Channel，應用程式類型選 **Web app**。
2. 準備 FocusFlow 的 HTTPS 網址。在該 Channel 的 LINE Login 設定登記回呼網址，例如 `https://focusflow.example/api/v1/auth/line/callback`。
3. 在服務端 `.env` 填入 `LINE_LOGIN_CHANNEL_ID` 和 `LINE_LOGIN_CHANNEL_SECRET`，並將 `PUBLIC_ORIGIN` 設為同一個 HTTPS 來源。
4. 執行 `npm run db:migrate` 後重新啟動後端。用有權測試該 Channel 的 LINE 帳號按「使用 LINE 登入」。

本機 HTTP 入口繼續支援 FocusFlow 帳密登入。LINE Login 在缺少 Channel 設定或目前網址未使用 HTTPS 時會停用。伺服器以一次性 state、PKCE 和 nonce 驗證授權，並由 LINE 驗證 ID token。LINE 帳號識別與 FocusFlow 帳號綁定，課程權限仍由既有修課紀錄決定。

LINE 登入處理帳號身分。LINE 提問機器人要另外接 Messaging API、事件回呼、課程問答與回覆流程。

## 參考

- [LINE Login 網頁整合](https://developers.line.biz/en/docs/line-login/integrate-line-login/)
- [LINE Login PKCE](https://developers.line.biz/en/docs/line-login/integrate-pkce/)
- [LINE ID Token 驗證](https://developers.line.biz/en/reference/line-login/#verify-id-token)
