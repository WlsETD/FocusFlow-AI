# FocusFlow LINE 登入

首次透過 LINE Login v2.1 登入會建立獨立學生帳號，不需要 Email 或密碼。再次登入會回到同一個 LINE 帳號。用 Email 登入的學生可以到「LINE 問答」連結 LINE，供官方帳號查詢該學生的課程。兩個帳號的角色、修課與進度各自獨立。

## 啟用真實 LINE 登入

1. 在 LINE Developers Console 建立 **LINE Login** Channel，應用程式類型選 **Web app**。
2. 準備 FocusFlow 的 HTTPS 網址。在該 Channel 的 LINE Login 設定登記回呼網址，例如 `https://focusflow.example/api/v1/auth/line/callback`。
3. 在服務端 `.env` 填入 `LINE_LOGIN_CHANNEL_ID` 和 `LINE_LOGIN_CHANNEL_SECRET`，並將 `PUBLIC_ORIGIN` 設為同一個 HTTPS 來源。
4. 執行 `npm run db:migrate` 後重新啟動後端。用有權測試該 Channel 的 LINE 帳號按「使用 LINE 登入」。

本機 HTTP 入口繼續支援 FocusFlow 帳密登入。LINE Login 在缺少 Channel 設定或目前網址未使用 HTTPS 時會停用。伺服器以一次性 state、PKCE 和 nonce 驗證授權，並由 LINE 驗證 ID token。課程權限仍由既有修課紀錄決定。

## 啟用 LINE 官方帳號 Bot

1. 在同一個 LINE Provider 底下連接 LINE Login Channel 與官方帳號的 Messaging API Channel，讓兩個 Channel 使用相同的使用者識別碼。
2. 在伺服器的 `.env` 設定 Messaging API 的 `LINE_BOT_CHANNEL_SECRET` 和 `LINE_BOT_CHANNEL_ACCESS_TOKEN`。保留既有的 LINE Login 設定。
3. 執行 `npm run db:migrate`、重啟服務。在 Messaging API 設定將 webhook 指向 FocusFlow 公開 HTTPS 網址的 `/api/v1/line/webhook`，執行 Verify 並啟用 webhook。
4. 用 LINE 登入，或在 Email 學生帳號內連結 LINE。加入官方帳號好友後，傳送「啟用 AI 問答」，收到確認後再傳送「課程」。若兩種帳號都存在，官方帳號優先查詢主動連結的 Email 帳號，網站則使用目前登入的帳號。

此階段支援一對一聊天室、原始請求驗簽、事件去重及課程清單。事件先寫入資料庫再送出回覆，每個事件只嘗試回覆一次。學生可以輸入教材關鍵字，Bot 會從有修課資格的已發布課程搜尋逐字稿，附上可開啟指定時間點的連結。若設定 OpenAI，會依教材產生回答並附上影片連結。

- [Messaging API webhook 驗簽](https://developers.line.biz/en/docs/messaging-api/verify-webhook-signature/)
- [LINE 使用者識別碼與 Provider](https://developers.line.biz/en/docs/messaging-api/getting-user-ids/)

## 參考

- [LINE Login 網頁整合](https://developers.line.biz/en/docs/line-login/integrate-line-login/)
- [LINE Login PKCE](https://developers.line.biz/en/docs/line-login/integrate-pkce/)
- [LINE ID Token 驗證](https://developers.line.biz/en/reference/line-login/#verify-id-token)
